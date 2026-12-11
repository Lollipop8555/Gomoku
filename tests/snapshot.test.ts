import { describe, expect, it } from 'vitest'
import { createSnapshot, parseSnapshot } from '../src/game/snapshot'
import { BLACK, WHITE } from '../src/game/types'
import { indexOf } from '../src/game/rules'

const at = (r: number, c: number) => indexOf(r, c)
const moves = [
  [7, 7, BLACK],
  [7, 8, WHITE],
  [8, 8, BLACK],
  [6, 8, WHITE],
  [6, 9, BLACK],
].map(([r, c, p]) => ({ index: at(r as number, c as number), player: p as 1 | 2 }))

describe('match snapshots', () => {
  it('round-trips moves and settings', () => {
    const snap = createSnapshot({
      mode: 'pve',
      difficulty: 'hard',
      side: 'white',
      humanColor: WHITE,
      moves,
      phase: 'playing',
      result: null,
    })
    expect(snap).not.toBeNull()

    const parsed = parseSnapshot(JSON.stringify(snap))
    expect(parsed?.moves).toEqual(moves)
    expect(parsed?.mode).toBe('pve')
    expect(parsed?.difficulty).toBe('hard')
    expect(parsed?.side).toBe('white')
    expect(parsed?.humanColor).toBe(WHITE)
    expect(parsed?.phase).toBe('playing')
  })

  it('does not persist an empty game', () => {
    const snap = createSnapshot({
      mode: 'pvp',
      difficulty: 'normal',
      side: 'black',
      humanColor: BLACK,
      moves: [],
      phase: 'home',
      result: null,
    })
    expect(snap).toBeNull()
  })

  it('re-derives a win instead of trusting the stored result', () => {
    const win = [
      [3, 3, BLACK],
      [9, 9, WHITE],
      [3, 4, BLACK],
      [9, 10, WHITE],
      [3, 5, BLACK],
      [9, 11, WHITE],
      [3, 6, BLACK],
      [9, 12, WHITE],
      [3, 7, BLACK],
    ].map(([r, c, p]) => ({ index: at(r as number, c as number), player: p as 1 | 2 }))

    const snap = createSnapshot({
      mode: 'pvp',
      difficulty: 'easy',
      side: 'black',
      humanColor: BLACK,
      moves: win,
      phase: 'playing',
      result: null,
    })
    const parsed = parseSnapshot(JSON.stringify(snap))
    expect(parsed?.phase).toBe('ended')
    expect(parsed?.result?.winner).toBe(BLACK)
    expect(parsed?.result?.line).toHaveLength(5)
  })

  it('rejects corrupt or inconsistent data', () => {
    expect(parseSnapshot('not json')).toBeNull()
    expect(parseSnapshot(null)).toBeNull()

    const base = createSnapshot({
      mode: 'pve',
      difficulty: 'normal',
      side: 'black',
      humanColor: BLACK,
      moves,
      phase: 'playing',
      result: null,
    })!
    expect(parseSnapshot(JSON.stringify({ ...base, v: 99 }))).toBeNull()
    expect(
      parseSnapshot(JSON.stringify({ ...base, moves: [base.moves[0], base.moves[0]] })),
    ).toBeNull()
    expect(
      parseSnapshot(
        JSON.stringify({
          ...base,
          moves: [base.moves[0], { index: base.moves[2].index, player: BLACK }],
        }),
      ),
    ).toBeNull()
    expect(
      parseSnapshot(JSON.stringify({ ...base, moves: [{ index: 9999, player: BLACK }] })),
    ).toBeNull()
  })
})
