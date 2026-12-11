export const BOARD_SIZE = 15
export const CELL_COUNT = BOARD_SIZE * BOARD_SIZE

export const BLACK = 1
export const WHITE = 2

export type Player = 1 | 2
export type Cell = 0 | 1 | 2
export type Difficulty = 'easy' | 'normal' | 'hard'
export type GameMode = 'pve' | 'pvp'

export interface Move {
  /** Board index (row * BOARD_SIZE + col). */
  index: number
  player: Player
}

export interface GameResult {
  /** 0 means draw. */
  winner: Player | 0
  /** Cells of the winning line, empty when the game ended in a draw. */
  line: number[]
}
