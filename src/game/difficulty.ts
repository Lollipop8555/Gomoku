import type { Difficulty } from './types'

export interface DifficultySetting {
  /** Nominal search depth in plies. */
  depth: number
  /** Candidate moves kept per node. */
  breadth: number
  /** Hard thinking-time ceiling in milliseconds. */
  timeMs: number
  /** Minimum "thinking" pause so the opponent feels deliberate. */
  minDelayMs: number
  /** Chance of picking a slightly worse (human-like) move. */
  randomness: number
}

export const DIFFICULTY_SETTINGS: Record<Difficulty, DifficultySetting> = {
  easy: {
    depth: 2,
    breadth: 10,
    timeMs: 300,
    minDelayMs: 380,
    randomness: 0.55,
  },
  normal: {
    depth: 8,
    breadth: 14,
    timeMs: 900,
    minDelayMs: 520,
    randomness: 0.08,
  },
  hard: {
    depth: 14,
    breadth: 14,
    timeMs: 2000,
    minDelayMs: 620,
    randomness: 0,
  },
}

export const DIFFICULTY_ORDER: Difficulty[] = ['easy', 'normal', 'hard']
