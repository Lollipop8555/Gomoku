import { describe, expect, it } from 'vitest'
import { BLACK, WHITE } from '../src/game/types'
import { createBoard, forbiddenReason, indexOf, winningLine } from '../src/game/rules'

const at = (r: number, c: number) => indexOf(r, c)

function boardWith(black: Array<[number, number]>, white: Array<[number, number]> = []) {
  const board = createBoard()
  for (const [r, c] of black) board[at(r, c)] = BLACK
  for (const [r, c] of white) board[at(r, c)] = WHITE
  return board
}

describe('renju rules', () => {
  it('forbids an overline for black', () => {
    const board = boardWith([[7, 3], [7, 4], [7, 5], [7, 6], [7, 8]])
    expect(forbiddenReason(board, at(7, 7))).toBe('overline')
  })

  it('lets an exact five override the forbidden check', () => {
    const board = boardWith([[7, 5], [7, 6], [7, 7], [7, 8]])
    expect(forbiddenReason(board, at(7, 4))).toBeNull()
    board[at(7, 4)] = BLACK
    expect(winningLine(board, at(7, 4))).toHaveLength(5)
  })

  it('forbids a double four', () => {
    const board = boardWith([
      [7, 8], [7, 9], [7, 10],
      [8, 7], [9, 7], [10, 7],
    ])
    expect(forbiddenReason(board, at(7, 7))).toBe('double-four')
  })

  it('forbids a double three', () => {
    const board = boardWith([[7, 8], [7, 9], [8, 7], [9, 7]])
    expect(forbiddenReason(board, at(7, 7))).toBe('double-three')
  })

  it('allows a single open three', () => {
    const board = boardWith([[7, 8], [7, 9]])
    expect(forbiddenReason(board, at(7, 10))).toBeNull()
  })

  it('lets white win with an overline', () => {
    const board = boardWith([], [[9, 2], [9, 3], [9, 4], [9, 5], [9, 6], [9, 7]])
    expect(winningLine(board, at(9, 4))).toHaveLength(6)
  })
})
