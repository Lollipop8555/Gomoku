import {
  BLACK,
  CELL_COUNT,
  WHITE,
  type Difficulty,
  type GameMode,
  type GameResult,
  type Move,
  type Player,
} from './types'
import { createBoard, winningLine } from './rules'

export type SideChoice = 'black' | 'white' | 'random'

export const SNAPSHOT_VERSION = 1

/** Fully resumable state of a match, persisted after every move. */
export interface SavedGame {
  v: number
  mode: GameMode
  difficulty: Difficulty
  side: SideChoice
  humanColor: Player
  moves: Move[]
  phase: 'playing' | 'ended'
  result: GameResult | null
  updatedAt: number
}

export interface SnapshotInput {
  mode: GameMode
  difficulty: Difficulty
  side: SideChoice
  humanColor: Player
  moves: Move[]
  phase: 'home' | 'playing' | 'ended'
  result: GameResult | null
}

export function createSnapshot(input: SnapshotInput): SavedGame | null {
  if (!input.moves.length) return null
  return {
    v: SNAPSHOT_VERSION,
    mode: input.mode,
    difficulty: input.difficulty,
    side: input.side,
    humanColor: input.humanColor,
    moves: input.moves.map((move) => ({ ...move })),
    phase: input.phase === 'ended' ? 'ended' : 'playing',
    result: input.result
      ? { winner: input.result.winner, line: [...input.result.line] }
      : null,
    updatedAt: Date.now(),
  }
}

/**
 * Validate a serialized match. Anything inconsistent (wrong turn order, a
 * stone on an occupied point, a fake result) is rejected, and the ending is
 * re-derived from the board rather than trusted from storage.
 */
export function parseSnapshot(raw: string | null): SavedGame | null {
  if (!raw) return null
  try {
    const data = JSON.parse(raw) as Record<string, unknown>
    if (!data || data.v !== SNAPSHOT_VERSION) return null

    const stored = data.moves
    if (!Array.isArray(stored) || stored.length === 0) return null
    if (stored.length > CELL_COUNT) return null

    const board = createBoard()
    const moves: Move[] = []

    for (let i = 0; i < stored.length; i += 1) {
      const entry = stored[i] as { index?: unknown; player?: unknown } | null
      if (!entry || typeof entry.index !== 'number') return null
      const index = entry.index
      if (!Number.isInteger(index) || index < 0 || index >= CELL_COUNT) return null
      if (board[index] !== 0) return null

      const player: Player = i % 2 === 0 ? BLACK : WHITE
      if (entry.player !== player) return null

      board[index] = player
      moves.push({ index, player })
    }

    const last = moves[moves.length - 1]
    const line = winningLine(board, last.index)
    const finish: GameResult | null = line
      ? { winner: last.player, line }
      : moves.length === CELL_COUNT
        ? { winner: 0, line: [] }
        : null

    return {
      v: SNAPSHOT_VERSION,
      mode: data.mode === 'pvp' ? 'pvp' : 'pve',
      difficulty:
        data.difficulty === 'easy' || data.difficulty === 'hard'
          ? data.difficulty
          : 'normal',
      side:
        data.side === 'white' || data.side === 'random' ? data.side : 'black',
      humanColor: data.humanColor === WHITE ? WHITE : BLACK,
      moves,
      phase: finish ? 'ended' : 'playing',
      result: finish,
      updatedAt: typeof data.updatedAt === 'number' ? data.updatedAt : Date.now(),
    }
  } catch {
    return null
  }
}
