import { describe, expect, it } from 'vitest'
import { GomokuEngine } from '../src/game/ai'
import { BLACK, WHITE } from '../src/game/types'
import { forbiddenReason, indexOf } from '../src/game/rules'

const at = (r: number, c: number) => indexOf(r, c)

function setup(black: Array<[number, number]>, white: Array<[number, number]>) {
  const engine = new GomokuEngine()
  for (const [r, c] of black) engine.play(at(r, c), BLACK)
  for (const [r, c] of white) engine.play(at(r, c), WHITE)
  return engine
}

describe('AI basics', () => {
  it('opens in the center', () => {
    const engine = new GomokuEngine()
    expect(engine.bestMove(BLACK, 'normal').move).toBe(at(7, 7))
  })

  it('takes an immediate win', () => {
    const engine = setup([[9, 5], [9, 6], [9, 7]], [[6, 5], [6, 6], [6, 7], [6, 8]])
    expect([at(6, 4), at(6, 9)]).toContain(engine.bestMove(WHITE, 'normal').move)
  })

  it('blocks a five threat', () => {
    const engine = setup([[4, 4], [4, 5], [4, 6], [4, 7]], [[4, 3], [10, 10], [11, 11]])
    expect(engine.bestMove(WHITE, 'hard').move).toBe(at(4, 8))
  })

  it('does not return a forbidden point for black', () => {
    const engine = setup([[7, 5], [7, 6], [8, 7], [9, 7]], [[10, 10], [11, 11], [4, 4]])
    const move = engine.bestMove(BLACK, 'hard').move
    expect(move).toBeGreaterThanOrEqual(0)
    expect(forbiddenReason(engine.board, move)).toBeNull()
  })
})

describe('opening book', () => {
  it('answers a center stone diagonally', () => {
    const engine = new GomokuEngine()
    engine.play(at(7, 7), BLACK)
    const move = engine.bestMove(WHITE, 'normal').move
    expect([at(6, 6), at(8, 8), at(6, 8), at(8, 6)]).toContain(move)
  })

  it('completes the diagonal exchange as black', () => {
    const engine = new GomokuEngine()
    engine.play(at(7, 7), BLACK)
    engine.play(at(6, 6), WHITE)
    expect(engine.bestMove(BLACK, 'normal').move).toBe(at(8, 8))
  })

  it('mirrors the opposite diagonal', () => {
    const engine = new GomokuEngine()
    engine.play(at(7, 7), BLACK)
    engine.play(at(8, 6), WHITE)
    expect(engine.bestMove(BLACK, 'normal').move).toBe(at(6, 8))
  })

  it('takes the center when the first stone is elsewhere', () => {
    const engine = new GomokuEngine()
    engine.play(at(3, 3), BLACK)
    expect(engine.bestMove(WHITE, 'normal').move).toBe(at(7, 7))
  })
})

describe('VCF (continuous fours)', () => {
  it('finds an open-four win', () => {
    const engine = setup([[7, 6], [7, 7], [7, 8]], [[10, 10], [10, 11], [11, 10]])
    const move = engine.findForcedWin(BLACK, 6)
    expect([at(7, 5), at(7, 9)]).toContain(move)
  })

  it('returns null in a quiet position', () => {
    const engine = setup([[7, 7]], [[8, 8]])
    expect(engine.findForcedWin(BLACK, 6)).toBeNull()
  })

  it('yields when the opponent already threatens five', () => {
    const engine = setup([[7, 6], [7, 7], [7, 8]], [[10, 5], [10, 6], [10, 7], [10, 8]])
    expect(engine.findForcedWin(BLACK, 6)).toBeNull()
  })
})

describe('VCT (fours + live threes)', () => {
  it('finds the double-three intersection', () => {
    const engine = setup(
      [[10, 10], [11, 11], [4, 4], [6, 5]],
      [[7, 5], [7, 6], [8, 7], [9, 7]],
    )
    expect(engine.findVctWin(WHITE, 8)).toBe(at(7, 7))
  })

  it('recognises broken (jump) live threes', () => {
    const engine = setup([[10, 10]], [[7, 5], [7, 6]])
    expect(engine.isLiveThree(at(7, 8), WHITE)).toBe(true)
    expect(engine.isLiveThree(at(7, 7), WHITE)).toBe(true)
    expect(engine.isLiveThree(at(7, 9), WHITE)).toBe(false)
  })

  it('treats a defender live three as a counter-four threat', () => {
    const engine = setup(
      [[10, 10], [11, 11], [4, 4], [3, 3], [3, 4], [3, 5]],
      [[7, 5], [7, 6], [8, 7], [9, 7]],
    )
    // Black can answer a three attack with a four, so white may not claim a
    // three-based forced win here. The search stays conservative.
    expect(engine.findVctWin(WHITE, 8)).toBeNull()
  })

  it('never returns a forbidden move for black', () => {
    const engine = setup([[7, 5], [7, 6], [8, 7], [9, 7]], [[10, 10], [11, 11], [4, 4]])
    const move = engine.findVctWin(BLACK, 8)
    expect(move === null || forbiddenReason(engine.board, move) === null).toBe(true)
  })
})
