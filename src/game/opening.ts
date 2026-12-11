import { BOARD_SIZE, BLACK, WHITE, type Player } from './types'
import { forbiddenReason, indexOf } from './rules'

const CENTER = indexOf(BOARD_SIZE >> 1, BOARD_SIZE >> 1)
const DIAGONALS = [indexOf(6, 6), indexOf(8, 8), indexOf(6, 8), indexOf(8, 6)]

/** Opposite diagonal of the center, used for the classic diagonal exchange. */
const OPPOSITE: Record<number, number> = {
  [indexOf(6, 6)]: indexOf(8, 8),
  [indexOf(8, 8)]: indexOf(6, 6),
  [indexOf(6, 8)]: indexOf(8, 6),
  [indexOf(8, 6)]: indexOf(6, 8),
}

/**
 * Tiny opening book for the first two plies. It keeps the opening instant and
 * stable instead of spending the full search budget on a nearly empty board:
 * black opens in the center, white answers diagonally, black completes the
 * diagonal exchange. Everything later is handled by the search.
 */
export function openingReply(board: Int8Array, player: Player): number | null {
  let stones = 0
  let blackStone = -1
  let whiteStone = -1

  for (let cell = 0; cell < board.length; cell += 1) {
    if (board[cell] === 0) continue
    stones += 1
    if (stones > 3) return null
    if (board[cell] === BLACK) blackStone = cell
    else whiteStone = cell
  }

  if (stones === 0) {
    return player === BLACK ? CENTER : null
  }

  if (stones === 1 && player === WHITE) {
    const only = blackStone >= 0 ? blackStone : whiteStone
    if (only < 0) return null
    const row = Math.floor(only / BOARD_SIZE)
    const col = only % BOARD_SIZE

    if (Math.abs(row - 7) + Math.abs(col - 7) === 0) {
      return DIAGONALS.find((cell) => board[cell] === 0) ?? null
    }
    if (board[CENTER] === 0) return CENTER
    return null
  }

  if (stones === 2 && player === BLACK && blackStone === CENTER && whiteStone >= 0) {
    const reply = OPPOSITE[whiteStone]
    if (
      reply !== undefined &&
      board[reply] === 0 &&
      forbiddenReason(board, reply) === null
    ) {
      return reply
    }
  }

  return null
}
