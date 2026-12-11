import {
  BLACK,
  BOARD_SIZE,
  CELL_COUNT,
  WHITE,
  type Difficulty,
  type Player,
} from './types'
import {
  DIRECTIONS,
  createBoard,
  forbiddenReason,
  indexOf,
  isInside,
  other,
  winningLine,
} from './rules'
import { DIFFICULTY_SETTINGS } from './difficulty'
import { openingReply } from './opening'

const MATE = 50_000_000

/** Hard cap for one threat-space search; the clock usually stops it first. */
const VCT_NODE_LIMIT = 200_000

/** Score of a five-wide window, indexed by the number of stones of one colour. */
const WINDOW_SCORE = [0, 5, 45, 800, 20_000, 4_000_000]

/** Score used for move ordering, indexed by the length of a connected run. */
const SHAPE_SCORE = [0, 6, 80, 900, 16_000, 1_000_000]

/**
 * Every six-cell window that becomes an open four (`011110`) by filling one
 * gap. This covers contiguous and broken ("jump") live threes alike.
 */
const LIVE_THREES: ReadonlyArray<{ pattern: string; fill: number }> = [
  { pattern: '001110', fill: 1 },
  { pattern: '010110', fill: 2 },
  { pattern: '011010', fill: 3 },
  { pattern: '011100', fill: 4 },
]

/* ------------------------------------------------------------------ */
/* Static geometry and hashing                                        */
/* ------------------------------------------------------------------ */

const LINES: number[][] = []
const CELL_LINES: number[][] = Array.from({ length: CELL_COUNT }, () => [])

function registerLine(cells: number[]): void {
  if (cells.length < 5) return
  const id = LINES.length
  LINES.push(cells)
  for (const cell of cells) CELL_LINES[cell].push(id)
}

function buildLines(): void {
  for (let r = 0; r < BOARD_SIZE; r += 1) {
    const cells: number[] = []
    for (let c = 0; c < BOARD_SIZE; c += 1) cells.push(indexOf(r, c))
    registerLine(cells)
  }
  for (let c = 0; c < BOARD_SIZE; c += 1) {
    const cells: number[] = []
    for (let r = 0; r < BOARD_SIZE; r += 1) cells.push(indexOf(r, c))
    registerLine(cells)
  }
  // ↘ diagonals
  for (let start = 0; start < BOARD_SIZE; start += 1) {
    const cells: number[] = []
    for (let r = 0, c = start; r < BOARD_SIZE && c < BOARD_SIZE; r += 1, c += 1) {
      cells.push(indexOf(r, c))
    }
    registerLine(cells)
  }
  for (let start = 1; start < BOARD_SIZE; start += 1) {
    const cells: number[] = []
    for (let r = start, c = 0; r < BOARD_SIZE && c < BOARD_SIZE; r += 1, c += 1) {
      cells.push(indexOf(r, c))
    }
    registerLine(cells)
  }
  // ↙ diagonals
  for (let start = 0; start < BOARD_SIZE; start += 1) {
    const cells: number[] = []
    for (let r = 0, c = start; r < BOARD_SIZE && c >= 0; r += 1, c -= 1) {
      cells.push(indexOf(r, c))
    }
    registerLine(cells)
  }
  for (let start = 1; start < BOARD_SIZE; start += 1) {
    const cells: number[] = []
    for (let r = start, c = BOARD_SIZE - 1; r < BOARD_SIZE && c >= 0; r += 1, c -= 1) {
      cells.push(indexOf(r, c))
    }
    registerLine(cells)
  }
}

buildLines()

const NEIGHBOURS: number[][] = Array.from({ length: CELL_COUNT }, (_, cell) => {
  const r = Math.floor(cell / BOARD_SIZE)
  const c = cell % BOARD_SIZE
  const out: number[] = []
  for (let dr = -2; dr <= 2; dr += 1) {
    for (let dc = -2; dc <= 2; dc += 1) {
      if (dr === 0 && dc === 0) continue
      const rr = r + dr
      const cc = c + dc
      if (isInside(rr, cc)) out.push(indexOf(rr, cc))
    }
  }
  return out
})

let seed = 0x9e3779b9
function nextRandom(): number {
  seed ^= seed << 13
  seed ^= seed >>> 17
  seed ^= seed << 5
  return seed >>> 0
}

const ZOBRIST = new Uint32Array(CELL_COUNT * 2)
for (let i = 0; i < ZOBRIST.length; i += 1) {
  ZOBRIST[i] = nextRandom() || 0x1234567
}

interface TTEntry {
  depth: number
  score: number
  /** 0 = exact, 1 = lower bound, 2 = upper bound. */
  flag: 0 | 1 | 2
  move: number
}

export interface SearchResult {
  move: number
  score: number
  depth: number
  nodes: number
  timeMs: number
}

/* ------------------------------------------------------------------ */
/* Engine                                                             */
/* ------------------------------------------------------------------ */

export class GomokuEngine {
  readonly board: Int8Array = createBoard()

  private readonly lineScores: Float64Array = new Float64Array(LINES.length * 2)
  private readonly nearby: Uint8Array = new Uint8Array(CELL_COUNT)
  private readonly tt = new Map<number, TTEntry>()

  private hash = 0
  private blackTotal = 0
  private whiteTotal = 0
  private nodes = 0
  private deadline = 0
  private timedOut = false
  private breadthLimit = 12
  /** Two killer moves per ply, tried right after the transposition move. */
  private readonly killers: number[][] = Array.from({ length: 64 }, () => [-1, -1])
  private vcfNodes = 0
  private vcfDeadline = 0

  /** Clear the board while keeping the (position-keyed) transposition table. */
  reset(): void {
    this.board.fill(0)
    this.nearby.fill(0)
    this.lineScores.fill(0)
    this.hash = 0
    this.blackTotal = 0
    this.whiteTotal = 0
    this.nodes = 0
    this.vcfNodes = 0
    this.timedOut = false
    for (const killer of this.killers) {
      killer[0] = -1
      killer[1] = -1
    }
    if (this.tt.size > 240_000) this.tt.clear()
  }

  play(index: number, player: Player): void {
    this.place(index, player)
  }

  /** Best move for `player`, or -1 when the board is full. */
  bestMove(player: Player, difficulty: Difficulty): SearchResult {
    const setting = DIFFICULTY_SETTINGS[difficulty]
    this.breadthLimit = setting.breadth
    this.nodes = 0
    this.timedOut = false
    this.deadline = performance.now() + setting.timeMs

    const started = performance.now()

    const book = openingReply(this.board, player)
    if (book !== null) {
      return this.result(book, 0, 0, started)
    }

    const pool = this.emptyNearby()
    const candidates = this.rootCandidates(player)
    if (candidates.length === 0) {
      return { move: -1, score: 0, depth: 0, nodes: 0, timeMs: 0 }
    }
    if (candidates.length === 1) {
      return this.result(candidates[0], 0, 1, started)
    }

    // Always take a win that is already on the board.
    for (const move of candidates) {
      if (this.isWinningMove(move, player)) {
        return this.result(move, MATE, 1, started)
      }
    }

    // If the opponent can finish next move, blocking is the only sensible reply.
    // For black the block itself must also be a legal, non-forbidden point.
    const threats = this.winningPoints(other(player), pool).filter(
      (move) => player !== BLACK || forbiddenReason(this.board, move) === null,
    )
    if (threats.length === 1) {
      return this.result(threats[0], 0, 1, started)
    }

    // Threat-space search (fours + open threes): finds forced wins far beyond
    // the nominal depth.
    if (difficulty === 'hard') {
      this.vcfNodes = 0
      this.vcfDeadline = Math.min(this.deadline, performance.now() + 450)
      const forced = this.findVctMove(player, 8)
      if (forced !== null) {
        return this.result(forced, MATE, 1, started)
      }
    }

    let ordered = candidates
    let bestMove = candidates[0]
    let bestScore = -Infinity
    let reachedDepth = 0
    let lastScores = new Map<number, number>()

    for (let depth = 2; depth <= setting.depth; depth += 2) {
      const search = this.rootSearch(player, depth, ordered, setting.randomness > 0)
      if (this.timedOut) break
      bestMove = search.move
      bestScore = search.score
      reachedDepth = depth
      lastScores = search.scores
      ordered = [bestMove, ...ordered.filter((move) => move !== bestMove)]
      if (Math.abs(bestScore) > MATE / 2) break
    }

    if (setting.randomness > 0 && reachedDepth > 0) {
      bestMove = this.pickHumanish(bestMove, bestScore, lastScores, setting.randomness)
    }

    // Do not walk into the opponent's continuous-four kill.
    if (difficulty === 'hard' && reachedDepth > 0 && Math.abs(bestScore) < MATE / 2) {
      bestMove = this.avoidVcfLoss(player, ordered, bestMove, 240)
    }

    return this.result(bestMove, bestScore, reachedDepth, started)
  }

  /** Score of the current position from `player`'s point of view. */
  evaluatePosition(player: Player): number {
    return this.evaluate(player)
  }

  /** Diagnostic helper: run the continuous-four search with its own budget. */
  findForcedWin(player: Player, depth = 12): number | null {
    this.vcfNodes = 0
    this.vcfDeadline = performance.now() + 2000
    return this.findVcfMove(player, depth)
  }

  /** Diagnostic helper: would a stone here create a live three? */
  isLiveThree(cell: number, player: Player): boolean {
    return this.board[cell] === 0 && this.createsOpenThree(cell, player)
  }

  /** Diagnostic helper: run the full threat-space (VCT) search. */
  findVctWin(player: Player, depth = 8, budgetMs = 1500): number | null {
    this.vcfNodes = 0
    this.vcfDeadline = performance.now() + budgetMs
    return this.findVctMove(player, depth)
  }

  /** Diagnostic helper: nodes visited by the last threat search. */
  lastVctNodes(): number {
    return this.vcfNodes
  }

  /* ---------------------------------------------------------------- */

  private result(move: number, score: number, depth: number, started: number): SearchResult {
    return {
      move,
      score,
      depth,
      nodes: this.nodes,
      timeMs: Math.round(performance.now() - started),
    }
  }

  private rootCandidates(player: Player): number[] {
    const all = this.generate(player, Number.MAX_SAFE_INTEGER)
    if (player !== BLACK) return all
    // The AI must never choose a forbidden point for black.
    return all.filter((move) => forbiddenReason(this.board, move) === null)
  }

  private emptyNearby(): number[] {
    const out: number[] = []
    for (let cell = 0; cell < CELL_COUNT; cell += 1) {
      if (this.board[cell] === 0 && this.nearby[cell] > 0) out.push(cell)
    }
    return out
  }

  /** Would placing a stone here complete five, without mutating the board? */
  private isWinningMove(cell: number, player: Player): boolean {
    if (this.board[cell] !== 0) return false
    const r0 = Math.floor(cell / BOARD_SIZE)
    const c0 = cell % BOARD_SIZE

    for (const [dr, dc] of DIRECTIONS) {
      let count = 1

      let r = r0 + dr
      let c = c0 + dc
      while (isInside(r, c) && this.board[indexOf(r, c)] === player) {
        count += 1
        r += dr
        c += dc
      }

      r = r0 - dr
      c = c0 - dc
      while (isInside(r, c) && this.board[indexOf(r, c)] === player) {
        count += 1
        r -= dr
        c -= dc
      }

      if (player === BLACK ? count === 5 : count >= 5) return true
    }
    return false
  }

  private winningPoints(player: Player, pool: number[]): number[] {
    const out: number[] = []
    for (const cell of pool) {
      if (this.board[cell] === 0 && this.isWinningMove(cell, player)) out.push(cell)
    }
    return out
  }

  /**
   * Does a stone here create a four? Checked analytically over every
   * five-wide window through the point, without placing the stone.
   */
  private createsFour(cell: number, player: Player): boolean {
    const r0 = Math.floor(cell / BOARD_SIZE)
    const c0 = cell % BOARD_SIZE

    for (const [dr, dc] of DIRECTIONS) {
      for (let start = -4; start <= 0; start += 1) {
        let mine = 1
        let empty = 0
        let usable = true

        for (let k = 0; k < 5; k += 1) {
          const r = r0 + (start + k) * dr
          const c = c0 + (start + k) * dc
          if (!isInside(r, c)) {
            usable = false
            break
          }
          if (r === r0 && c === c0) continue
          const value = this.board[indexOf(r, c)]
          if (value === player) mine += 1
          else if (value === 0) empty += 1
          else {
            usable = false
            break
          }
        }

        if (usable && mine === 4 && empty === 1) return true
      }
    }
    return false
  }

  /**
   * Victory by Continuous Fours: the attacker only plays moves that make a
   * four, so the defender is forced to block. Returns true when a forced win
   * is found within `depth` attacking moves.
   */
  private vcf(player: Player, depth: number): boolean {
    this.vcfNodes += 1
    if (this.vcfNodes > 20_000) return false
    if ((this.vcfNodes & 255) === 0 && performance.now() > this.vcfDeadline) {
      return false
    }

    const pool = this.emptyNearby()
    for (const cell of pool) {
      if (this.isWinningMove(cell, player)) return true
    }
    if (depth <= 0) return false

    const opp = other(player)
    if (this.winningPoints(opp, pool).length > 0) return false

    for (const move of pool) {
      if (player === BLACK && forbiddenReason(this.board, move) !== null) continue
      if (!this.createsFour(move, player)) continue
      this.place(move, player)
      if (winningLine(this.board, move)) {
        this.unplace(move)
        return true
      }

      const wins = this.winningPoints(player, this.emptyNearby())
      let forced = false

      if (wins.length >= 2) {
        // Open four or double four: only one of the winning points can be blocked.
        forced = this.winningPoints(opp, this.emptyNearby()).length === 0
      } else if (wins.length === 1) {
        const block = wins[0]
        if (
          this.winningPoints(opp, this.emptyNearby()).length === 0 &&
          !this.isWinningMove(block, opp)
        ) {
          this.place(block, opp)
          forced = this.vcf(player, depth - 1)
          this.unplace(block)
        }
      }

      this.unplace(move)
      if (forced) return true
      if (this.vcfNodes > 20_000 || performance.now() > this.vcfDeadline) {
        return false
      }
    }
    return false
  }

  /** Root version of the VCF search that also reports the winning move. */
  private findVcfMove(player: Player, depth: number): number | null {
    const pool = this.emptyNearby()
    for (const cell of pool) {
      if (this.isWinningMove(cell, player)) return cell
    }
    if (depth <= 0) return null

    const opp = other(player)
    if (this.winningPoints(opp, pool).length > 0) return null

    for (const move of pool) {
      if (player === BLACK && forbiddenReason(this.board, move) !== null) continue
      if (!this.createsFour(move, player)) continue
      this.place(move, player)
      if (winningLine(this.board, move)) {
        this.unplace(move)
        return move
      }

      const wins = this.winningPoints(player, this.emptyNearby())
      let forced = false

      if (wins.length >= 2) {
        forced = this.winningPoints(opp, this.emptyNearby()).length === 0
      } else if (wins.length === 1) {
        const block = wins[0]
        if (
          this.winningPoints(opp, this.emptyNearby()).length === 0 &&
          !this.isWinningMove(block, opp)
        ) {
          this.place(block, opp)
          forced = this.vcf(player, depth - 1)
          this.unplace(block)
        }
      }

      this.unplace(move)
      if (forced) return move
      if (this.vcfNodes > 20_000 || performance.now() > this.vcfDeadline) return null
    }
    return null
  }

  private pickHumanish(
    bestMove: number,
    bestScore: number,
    scores: Map<number, number>,
    randomness: number,
  ): number {
    if (scores.size < 2 || Math.abs(bestScore) > MATE / 2) return bestMove

    const sorted = [...scores.entries()].sort((a, b) => b[1] - a[1])
    const floor = bestScore - Math.max(12_000, Math.abs(bestScore) * 0.25)
    const pool = sorted.filter(([, score]) => score >= floor).slice(0, 3)
    if (pool.length < 2) return bestMove

    if (Math.random() > randomness) return bestMove
    const weights = [0.5, 0.32, 0.18]
    const roll = Math.random()
    let acc = 0
    for (let i = 0; i < pool.length; i += 1) {
      acc += weights[i]
      if (roll <= acc) return pool[i][0]
    }
    return pool[0][0]
  }

  private rootSearch(
    player: Player,
    depth: number,
    moves: number[],
    exactScores: boolean,
  ): { move: number; score: number; scores: Map<number, number> } {
    const scores = new Map<number, number>()
    let alpha = -Infinity
    let bestMove = moves[0]
    let bestScore = -Infinity

    for (const move of moves) {
      this.place(move, player)
      let score: number
      if (winningLine(this.board, move)) {
        score = MATE
      } else {
        // The easy level samples among the top moves, so it needs comparable
        // scores instead of alpha-beta bounds.
        const beta = exactScores ? Infinity : -alpha
        score = -this.negamax(depth - 1, -Infinity, beta, other(player), 1)
      }
      this.unplace(move)

      if (this.timedOut) break

      scores.set(move, score)
      if (score > bestScore) {
        bestScore = score
        bestMove = move
      }
      if (score > alpha) alpha = score
    }

    return { move: bestMove, score: bestScore, scores }
  }

  private negamax(
    depth: number,
    alpha: number,
    beta: number,
    player: Player,
    ply: number,
  ): number {
    this.nodes += 1
    if ((this.nodes & 2047) === 0 && performance.now() > this.deadline) {
      this.timedOut = true
    }
    if (this.timedOut) return 0
    if (depth <= 0) return this.evaluate(player)

    const key = this.hash
    const cached = this.tt.get(key)
    let ttMove = -1
    if (cached) {
      ttMove = cached.move
      if (cached.depth >= depth) {
        if (cached.flag === 0) return cached.score
        if (cached.flag === 1 && cached.score >= beta) return cached.score
        if (cached.flag === 2 && cached.score <= alpha) return cached.score
      }
    }

    const opp = other(player)
    const pool = this.emptyNearby()
    if (this.winningPoints(player, pool).length > 0) return MATE - ply

    // Forced reply: with no immediate win of our own, a single opponent five
    // threat leaves blocking as the only non-losing option.
    const oppWins = this.winningPoints(opp, pool)
    let moves: number[]
    if (oppWins.length > 0) {
      moves = oppWins
    } else {
      const breadth = depth >= 4 ? this.breadthLimit : Math.max(6, this.breadthLimit - 4)
      moves = this.generate(player, breadth, ttMove, ply)
    }
    if (moves.length === 0) return 0

    const alphaStart = alpha
    let bestScore = -Infinity
    let bestMove = moves[0]
    let searched = 0

    for (const move of moves) {
      this.place(move, player)
      let score: number
      if (winningLine(this.board, move)) {
        score = MATE - ply
      } else if (searched === 0) {
        score = -this.negamax(depth - 1, -beta, -alpha, opp, ply + 1)
      } else {
        // Principal variation search: later moves are probed with a null window.
        score = -this.negamax(depth - 1, -alpha - 1, -alpha, opp, ply + 1)
        if (!this.timedOut && score > alpha && score < beta) {
          score = -this.negamax(depth - 1, -beta, -alpha, opp, ply + 1)
        }
      }
      this.unplace(move)
      searched += 1

      if (this.timedOut) return 0

      if (score > bestScore) {
        bestScore = score
        bestMove = move
      }
      if (score > alpha) alpha = score
      if (alpha >= beta) {
        const row = this.killers[ply]
        if (row && row[0] !== move) {
          row[1] = row[0]
          row[0] = move
        }
        break
      }
    }

    const flag: 0 | 1 | 2 = bestScore <= alphaStart ? 2 : bestScore >= beta ? 1 : 0
    if (Math.abs(bestScore) < MATE - 1000) {
      this.tt.set(key, { depth, score: bestScore, flag, move: bestMove })
    }
    return bestScore
  }

  /** Eleven-cell window through `cell`, the stone itself counted as ours. */
  private lineString(
    cell: number,
    player: Player,
    dr: number,
    dc: number,
    radius = 5,
  ): string {
    const r0 = Math.floor(cell / BOARD_SIZE)
    const c0 = cell % BOARD_SIZE
    let line = ''

    for (let k = -radius; k <= radius; k += 1) {
      if (k === 0) {
        line += '1'
        continue
      }
      const r = r0 + k * dr
      const c = c0 + k * dc
      if (!isInside(r, c)) {
        line += '2'
        continue
      }
      const value = this.board[indexOf(r, c)]
      line += value === 0 ? '0' : value === player ? '1' : '2'
    }
    return line
  }

  /** A stone here would create a live three, contiguous or broken. */
  private createsOpenThree(cell: number, player: Player): boolean {
    for (const [dr, dc] of DIRECTIONS) {
      const line = this.lineString(cell, player, dr, dc)
      for (let start = 0; start <= 5; start += 1) {
        const window = line.slice(start, start + 6)
        if (LIVE_THREES.some((shape) => shape.pattern === window)) return true
      }
    }
    return false
  }

  /**
   * Every defender move that prevents the open four threatened by this live
   * three: the gap that completes it and both ends of the six-cell window.
   * For double threats this is the union over all lines; requiring a win
   * against each of them keeps the search sound.
   */
  private openThreeBlocks(cell: number, player: Player): number[] {
    const blocks = new Set<number>()
    const r0 = Math.floor(cell / BOARD_SIZE)
    const c0 = cell % BOARD_SIZE

    for (const [dr, dc] of DIRECTIONS) {
      const line = this.lineString(cell, player, dr, dc)
      for (let start = 0; start <= 5; start += 1) {
        const window = line.slice(start, start + 6)
        const shape = LIVE_THREES.find((entry) => entry.pattern === window)
        if (!shape) continue

        for (const index of [0, 5, shape.fill]) {
          const offset = start + index - 5
          const r = r0 + offset * dr
          const c = c0 + offset * dc
          if (!isInside(r, c)) continue
          const target = indexOf(r, c)
          if (this.board[target] === 0) blocks.add(target)
        }
      }
    }
    return [...blocks]
  }

  private hasFourMove(player: Player, pool: number[]): boolean {
    for (const cell of pool) {
      if (this.board[cell] === 0 && this.createsFour(cell, player)) return true
    }
    return false
  }

  /** Threat moves ordered by the same heuristic that powers the main search. */
  private orderCandidates(player: Player, pool: number[]): number[] {
    return pool
      .map((cell) => ({ cell, score: this.pointScore(cell, player) }))
      .sort((a, b) => b.score - a.score)
      .map((entry) => entry.cell)
  }

  /**
   * VCT: like the VCF search, but the attacker may also open a three. The
   * defender then has to block one of its ends; every such block must still
   * lose. A defender counter-four would refute the line, so three-based
   * attacks are only accepted when the defender has no four available.
   */
  private vct(player: Player, depth: number): boolean {
    this.vcfNodes += 1
    if (this.vcfNodes > VCT_NODE_LIMIT) return false
    if ((this.vcfNodes & 63) === 0 && performance.now() > this.vcfDeadline) {
      return false
    }

    const pool = this.emptyNearby()
    for (const cell of pool) {
      if (this.isWinningMove(cell, player)) return true
    }
    if (depth <= 0) return false

    const opp = other(player)
    if (this.winningPoints(opp, pool).length > 0) return false
    let oppHasFour: boolean | null = null
    const ordered = this.orderCandidates(player, pool)

    for (const move of ordered) {
      if (player === BLACK && forbiddenReason(this.board, move) !== null) continue

      const four = this.createsFour(move, player)
      const three = !four && this.createsOpenThree(move, player)
      if (!four && !three) continue

      this.place(move, player)
      if (winningLine(this.board, move)) {
        this.unplace(move)
        return true
      }

      let forced = false

      if (four) {
        const wins = this.winningPoints(player, this.emptyNearby())
        if (wins.length >= 2) {
          forced = this.winningPoints(opp, this.emptyNearby()).length === 0
        } else if (wins.length === 1) {
          const block = wins[0]
          if (
            this.winningPoints(opp, this.emptyNearby()).length === 0 &&
            !this.isWinningMove(block, opp)
          ) {
            this.place(block, opp)
            forced = this.vct(player, depth - 1)
            this.unplace(block)
          }
        }
      } else {
        if (oppHasFour === null) oppHasFour = this.hasFourMove(opp, pool)
        if (oppHasFour) {
          this.unplace(move)
          continue
        }
        const blocks = this.openThreeBlocks(move, player)
        if (blocks.length >= 2) {
          forced = true
          for (const block of blocks) {
            if (this.board[block] !== 0 || this.isWinningMove(block, opp)) {
              forced = false
              break
            }
            this.place(block, opp)
            const ok = this.vct(player, depth - 1)
            this.unplace(block)
            if (!ok) {
              forced = false
              break
            }
          }
        }
      }

      this.unplace(move)
      if (forced) return true
      if (this.vcfNodes > VCT_NODE_LIMIT || performance.now() > this.vcfDeadline) return false
    }
    return false
  }

  /** Root version of the VCT search that reports the winning move. */
  private findVctMove(player: Player, depth: number): number | null {
    const pool = this.emptyNearby()
    for (const cell of pool) {
      if (this.isWinningMove(cell, player)) return cell
    }
    if (depth <= 0) return null

    const opp = other(player)
    if (this.winningPoints(opp, pool).length > 0) return null
    let oppHasFour: boolean | null = null
    const ordered = this.orderCandidates(player, pool)

    for (const move of ordered) {
      if (player === BLACK && forbiddenReason(this.board, move) !== null) continue

      const four = this.createsFour(move, player)
      const three = !four && this.createsOpenThree(move, player)
      if (!four && !three) continue

      this.place(move, player)
      if (winningLine(this.board, move)) {
        this.unplace(move)
        return move
      }

      let forced = false

      if (four) {
        const wins = this.winningPoints(player, this.emptyNearby())
        if (wins.length >= 2) {
          forced = this.winningPoints(opp, this.emptyNearby()).length === 0
        } else if (wins.length === 1) {
          const block = wins[0]
          if (
            this.winningPoints(opp, this.emptyNearby()).length === 0 &&
            !this.isWinningMove(block, opp)
          ) {
            this.place(block, opp)
            forced = this.vct(player, depth - 1)
            this.unplace(block)
          }
        }
      } else {
        if (oppHasFour === null) oppHasFour = this.hasFourMove(opp, pool)
        if (oppHasFour) {
          this.unplace(move)
          continue
        }
        const blocks = this.openThreeBlocks(move, player)
        if (blocks.length >= 2) {
          forced = true
          for (const block of blocks) {
            if (this.board[block] !== 0 || this.isWinningMove(block, opp)) {
              forced = false
              break
            }
            this.place(block, opp)
            const ok = this.vct(player, depth - 1)
            this.unplace(block)
            if (!ok) {
              forced = false
              break
            }
          }
        }
      }

      this.unplace(move)
      if (forced) return move
      if (this.vcfNodes > VCT_NODE_LIMIT || performance.now() > this.vcfDeadline) return null
    }
    return null
  }

  /**
   * Defensive threat search: check the best few root moves for a reply that
   * gives the opponent a forced win (four chains or double threes), and keep
   * the first move that survives.
   */
  private avoidVcfLoss(
    player: Player,
    ordered: number[],
    fallback: number,
    budgetMs: number,
  ): number {
    const opp = other(player)
    const end = performance.now() + budgetMs

    for (let i = 0; i < ordered.length && i < 4; i += 1) {
      if (performance.now() > end) break
      const move = ordered[i]
      if (this.board[move] !== 0) continue

      this.place(move, player)
      this.vcfNodes = 0
      this.vcfDeadline = Math.min(end, performance.now() + 120)
      const reply = this.findVctMove(opp, 6)
      this.unplace(move)

      if (reply === null) return move
    }
    return fallback
  }

  private generate(player: Player, limit: number, first?: number, ply = 0): number[] {
    const scored: Array<{ move: number; score: number }> = []

    for (let cell = 0; cell < CELL_COUNT; cell += 1) {
      if (this.board[cell] !== 0 || this.nearby[cell] === 0) continue
      scored.push({ move: cell, score: this.pointScore(cell, player) })
    }

    if (scored.length === 0) {
      const center = indexOf(BOARD_SIZE >> 1, BOARD_SIZE >> 1)
      return this.board[center] === 0 ? [center] : []
    }

    scored.sort((a, b) => b.score - a.score)

    const out: number[] = []
    if (first !== undefined && first >= 0) {
      const picked = scored.find((entry) => entry.move === first)
      if (picked) out.push(picked.move)
    }

    // Killer moves are cheap tactical refutations found in sibling nodes.
    const killerRow = this.killers[ply]
    if (killerRow) {
      for (const killer of killerRow) {
        if (killer < 0 || killer === first) continue
        if (this.board[killer] !== 0 || this.nearby[killer] === 0) continue
        if (!out.includes(killer)) out.push(killer)
      }
    }

    for (const entry of scored) {
      if (out.length >= limit) break
      if (entry.move === first) continue
      out.push(entry.move)
    }
    return out
  }

  private pointScore(cell: number, player: Player): number {
    return this.shapeScore(cell, player) + this.shapeScore(cell, other(player)) * 0.9
  }

  /** Value of an empty point for `player` if a stone were placed there. */
  private shapeScore(cell: number, player: Player): number {
    const r0 = Math.floor(cell / BOARD_SIZE)
    const c0 = cell % BOARD_SIZE
    let total = 0

    for (const [dr, dc] of DIRECTIONS) {
      let count = 1
      let open = 0

      let r = r0 + dr
      let c = c0 + dc
      while (isInside(r, c) && this.board[indexOf(r, c)] === player) {
        count += 1
        r += dr
        c += dc
      }
      if (isInside(r, c) && this.board[indexOf(r, c)] === 0) open += 1

      r = r0 - dr
      c = c0 - dc
      while (isInside(r, c) && this.board[indexOf(r, c)] === player) {
        count += 1
        r -= dr
        c -= dc
      }
      if (isInside(r, c) && this.board[indexOf(r, c)] === 0) open += 1

      const multiplier = open === 2 ? 1.5 : open === 1 ? 1 : 0.2
      total += SHAPE_SCORE[Math.min(count, 5)] * multiplier
    }

    return total
  }

  private evaluate(player: Player): number {
    const diff = this.blackTotal - this.whiteTotal * 1.12
    return player === BLACK ? diff : -diff
  }

  private place(cell: number, player: Player): void {
    this.board[cell] = player
    this.hash ^= ZOBRIST[cell * 2 + (player - 1)]
    for (const lineId of CELL_LINES[cell]) this.updateLine(lineId)
    for (const neighbour of NEIGHBOURS[cell]) this.nearby[neighbour] += 1
  }

  private unplace(cell: number): void {
    const player = this.board[cell]
    if (!player) return
    this.board[cell] = 0
    this.hash ^= ZOBRIST[cell * 2 + (player - 1)]
    for (const lineId of CELL_LINES[cell]) this.updateLine(lineId)
    for (const neighbour of NEIGHBOURS[cell]) this.nearby[neighbour] -= 1
  }

  /** Recompute both colours' score for one line and update the running totals. */
  private updateLine(lineId: number): void {
    const cells = LINES[lineId]
    const n = cells.length
    let black = 0
    let white = 0
    let b = 0
    let w = 0

    for (let i = 0; i < 5; i += 1) {
      const value = this.board[cells[i]]
      if (value === BLACK) b += 1
      else if (value === WHITE) w += 1
    }
    if (w === 0) black += WINDOW_SCORE[b]
    if (b === 0) white += WINDOW_SCORE[w]

    for (let i = 5; i < n; i += 1) {
      const leaving = this.board[cells[i - 5]]
      if (leaving === BLACK) b -= 1
      else if (leaving === WHITE) w -= 1
      const entering = this.board[cells[i]]
      if (entering === BLACK) b += 1
      else if (entering === WHITE) w += 1
      if (w === 0) black += WINDOW_SCORE[b]
      if (b === 0) white += WINDOW_SCORE[w]
    }

    this.blackTotal += black - this.lineScores[lineId * 2]
    this.whiteTotal += white - this.lineScores[lineId * 2 + 1]
    this.lineScores[lineId * 2] = black
    this.lineScores[lineId * 2 + 1] = white
  }
}
