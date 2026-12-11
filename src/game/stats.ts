import type { Difficulty } from './types'

export interface GameRecord {
  wins: number
  losses: number
  draws: number
}

export type Records = Record<Difficulty, GameRecord>

export type Outcome = 'win' | 'loss' | 'draw'

const LEVELS: Difficulty[] = ['easy', 'normal', 'hard']

function emptyRecord(): GameRecord {
  return { wins: 0, losses: 0, draws: 0 }
}

export function emptyRecords(): Records {
  return {
    easy: emptyRecord(),
    normal: emptyRecord(),
    hard: emptyRecord(),
  }
}

function count(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return 0
  return Math.floor(value)
}

/** Parse a persisted table, tolerating missing or corrupt entries. */
export function parseRecords(raw: string | null): Records {
  const out = emptyRecords()
  if (!raw) return out
  try {
    const data = JSON.parse(raw) as Record<string, unknown>
    if (!data || typeof data !== 'object') return out
    for (const level of LEVELS) {
      const entry = data[level] as Partial<GameRecord> | undefined
      if (!entry || typeof entry !== 'object') continue
      out[level] = {
        wins: count(entry.wins),
        losses: count(entry.losses),
        draws: count(entry.draws),
      }
    }
  } catch {
    return emptyRecords()
  }
  return out
}

export function serializeRecords(records: Records): string {
  return JSON.stringify(records)
}

/** Immutable increment so the table can live in a Vue ref. */
export function addResult(
  records: Records,
  difficulty: Difficulty,
  outcome: Outcome,
): Records {
  const current = records[difficulty]
  const key: keyof GameRecord =
    outcome === 'win' ? 'wins' : outcome === 'loss' ? 'losses' : 'draws'
  return {
    ...records,
    [difficulty]: { ...current, [key]: current[key] + 1 },
  }
}
