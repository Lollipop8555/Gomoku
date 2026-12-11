import { describe, expect, it } from 'vitest'
import { addResult, emptyRecords, parseRecords, serializeRecords } from '../src/game/stats'

describe('records', () => {
  it('starts empty', () => {
    const records = emptyRecords()
    expect(records.easy.wins + records.easy.losses + records.easy.draws).toBe(0)
    expect(parseRecords(null).hard.draws).toBe(0)
  })

  it('parses and sanitizes stored values', () => {
    const raw = JSON.stringify({
      easy: { wins: 2, losses: 1, draws: 0 },
      normal: { wins: 3.9, losses: -2, draws: 'x' },
    })
    const parsed = parseRecords(raw)
    expect(parsed.easy).toEqual({ wins: 2, losses: 1, draws: 0 })
    expect(parsed.normal).toEqual({ wins: 3, losses: 0, draws: 0 })
    expect(parsed.hard.wins).toBe(0)
    expect(parseRecords('{oops').normal.wins).toBe(0)
  })

  it('increments immutably per difficulty', () => {
    const a = addResult(emptyRecords(), 'normal', 'win')
    const b = addResult(a, 'normal', 'win')
    const c = addResult(b, 'normal', 'draw')

    expect(a.normal.wins).toBe(1)
    expect(b.normal.wins).toBe(2)
    expect(c.normal.draws).toBe(1)
    expect(c.normal.losses).toBe(0)
    expect(c.easy.wins).toBe(0)
    expect(a.normal.wins).toBe(1)
    expect(c).not.toBe(b)
  })

  it('round-trips', () => {
    const table = addResult(addResult(emptyRecords(), 'hard', 'loss'), 'hard', 'win')
    const parsed = parseRecords(serializeRecords(table))
    expect(parsed.hard).toEqual({ wins: 1, losses: 1, draws: 0 })
  })
})
