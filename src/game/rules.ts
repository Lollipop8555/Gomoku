import { BLACK, BOARD_SIZE, WHITE, type Player } from './types'

export const SIZE = BOARD_SIZE
export const CELLS = SIZE * SIZE

/** The four axes a line of five can live on. */
export const DIRECTIONS = [
  [0, 1],
  [1, 0],
  [1, 1],
  [1, -1],
] as const

export function indexOf(row: number, col: number): number {
  return row * SIZE + col
}

export function rowOf(index: number): number {
  return Math.floor(index / SIZE)
}

export function colOf(index: number): number {
  return index % SIZE
}

export function isInside(row: number, col: number): boolean {
  return row >= 0 && row < SIZE && col >= 0 && col < SIZE
}

export function createBoard(): Int8Array {
  return new Int8Array(CELLS)
}

export function other(player: Player): Player {
  return player === BLACK ? WHITE : BLACK
}

/**
 * All stones of `board[index]` that are connected to `index` along one axis,
 * including `index` itself. The result is ordered along the axis.
 */
export function lineThrough(
  board: Int8Array,
  index: number,
  dr: number,
  dc: number,
): number[] {
  const player = board[index]
  if (!player) return []

  const r = rowOf(index)
  const c = colOf(index)
  const back: number[] = []
  const forward: number[] = []

  let rr = r - dr
  let cc = c - dc
  while (isInside(rr, cc) && board[indexOf(rr, cc)] === player) {
    back.push(indexOf(rr, cc))
    rr -= dr
    cc -= dc
  }

  rr = r + dr
  cc = c + dc
  while (isInside(rr, cc) && board[indexOf(rr, cc)] === player) {
    forward.push(indexOf(rr, cc))
    rr += dr
    cc += dc
  }

  back.reverse()
  return [...back, index, ...forward]
}

/**
 * Winning line for the stone that was just played, or null.
 *
 * Renju: black only wins with an exact five (an overline is illegal anyway),
 * white wins with five or more.
 */
export function winningLine(board: Int8Array, index: number): number[] | null {
  const player = board[index] as Player
  if (!player) return null

  for (const [dr, dc] of DIRECTIONS) {
    const stones = lineThrough(board, index, dr, dc)
    if (stones.length === 5) return stones
    if (stones.length > 5 && player === WHITE) return stones
  }
  return null
}

export type ForbiddenReason = 'overline' | 'double-four' | 'double-three'

/**
 * Detect the three forbidden shapes for black: overline, double four and
 * double three. A move that completes an exact five always wins and therefore
 * overrides the forbidden check.
 *
 * `board[index]` must be empty; the stone is placed temporarily and removed
 * again, so the caller's board is never mutated.
 */
export function forbiddenReason(
  board: Int8Array,
  index: number,
): ForbiddenReason | null {
  if (board[index] !== 0) return null

  board[index] = BLACK
  try {
    let overline = false
    let fours = 0
    let openThrees = 0

    for (const [dr, dc] of DIRECTIONS) {
      const run = lineThrough(board, index, dr, dc)
      if (run.length === 5) return null
      if (run.length > 5) overline = true
      if (hasFour(board, index, dr, dc)) fours += 1
      if (hasOpenThree(board, index, dr, dc)) openThrees += 1
    }

    if (overline) return 'overline'
    if (fours >= 2) return 'double-four'
    if (openThrees >= 2) return 'double-three'
    return null
  } finally {
    board[index] = 0
  }
}

/** Does the stone at `index` take part in a four on this axis? */
function hasFour(
  board: Int8Array,
  index: number,
  dr: number,
  dc: number,
): boolean {
  const r0 = rowOf(index)
  const c0 = colOf(index)

  for (let start = -4; start <= 0; start += 1) {
    let black = 0
    let empty = -1
    let usable = true

    for (let k = 0; k < 5; k += 1) {
      const r = r0 + (start + k) * dr
      const c = c0 + (start + k) * dc
      if (!isInside(r, c)) {
        usable = false
        break
      }
      const value = board[indexOf(r, c)]
      if (value === BLACK) {
        black += 1
      } else if (value === 0) {
        if (empty >= 0) {
          usable = false
          break
        }
        empty = indexOf(r, c)
      } else {
        usable = false
        break
      }
    }

    if (!usable || black !== 4 || empty < 0) continue
    // The gap must complete an exact five; a sixth stone would be an overline,
    // which is not a legal winning point and therefore not a four either.
    if (completesExactFive(board, empty, dr, dc)) return true
  }

  return false
}

function completesExactFive(
  board: Int8Array,
  cell: number,
  dr: number,
  dc: number,
): boolean {
  board[cell] = BLACK
  const run = lineThrough(board, cell, dr, dc).length
  board[cell] = 0
  return run === 5
}

/**
 * An open three is a shape that becomes an open four with one more black stone.
 * We test every reachable point on the axis directly, which keeps the check
 * consistent with `hasOpenFour` and avoids fragile string patterns.
 */
function hasOpenThree(
  board: Int8Array,
  index: number,
  dr: number,
  dc: number,
): boolean {
  const r0 = rowOf(index)
  const c0 = colOf(index)

  for (let offset = -5; offset <= 5; offset += 1) {
    if (offset === 0) continue
    const r = r0 + offset * dr
    const c = c0 + offset * dc
    if (!isInside(r, c)) continue

    const cell = indexOf(r, c)
    if (board[cell] !== 0) continue

    board[cell] = BLACK
    const openFour = hasOpenFour(board, cell, dr, dc)
    board[cell] = 0
    if (openFour) return true
  }

  return false
}

function hasOpenFour(
  board: Int8Array,
  cell: number,
  dr: number,
  dc: number,
): boolean {
  const run = lineThrough(board, cell, dr, dc)
  if (run.length !== 4) return false

  const first = run[0]
  const last = run[run.length - 1]
  const before: [number, number] = [rowOf(first) - dr, colOf(first) - dc]
  const after: [number, number] = [rowOf(last) + dr, colOf(last) + dc]

  return (
    isInside(before[0], before[1]) &&
    board[indexOf(before[0], before[1])] === 0 &&
    isInside(after[0], after[1]) &&
    board[indexOf(after[0], after[1])] === 0
  )
}

export type MoveError = 'occupied' | 'forbidden'

/** null when the move is playable. */
export function moveError(
  board: Int8Array,
  index: number,
  player: Player,
): MoveError | null {
  if (board[index] !== 0) return 'occupied'
  if (player === BLACK && forbiddenReason(board, index) !== null) {
    return 'forbidden'
  }
  return null
}

/** True when `index` is a legal, currently playable point. */
export function isLegalMove(
  board: Int8Array,
  index: number,
  player: Player,
): boolean {
  return moveError(board, index, player) === null
}
