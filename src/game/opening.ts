import { BOARD_SIZE, WHITE, type Player } from './types'
import { indexOf } from './rules'

const CENTER = indexOf(BOARD_SIZE >> 1, BOARD_SIZE >> 1)

/**
 * Tiny opening book for the engine's very first reply. It keeps the opening
 * instant and stable: answer a center stone diagonally, otherwise take the
 * center. Later moves are handled by the search.
 */
export function openingReply(board: Int8Array, player: Player): number | null {
  if (player !== WHITE) return null

  let stone = -1
  let stones = 0
  for (let cell = 0; cell < board.length; cell += 1) {
    if (board[cell] !== 0) {
      stones += 1
      stone = cell
    }
  }
  if (stones !== 1) return null

  const row = Math.floor(stone / BOARD_SIZE)
  const col = stone % BOARD_SIZE
  const distance = Math.abs(row - 7) + Math.abs(col - 7)

  if (distance === 0) {
    const replies = [
      indexOf(6, 6),
      indexOf(8, 8),
      indexOf(6, 8),
      indexOf(8, 6),
    ]
    return replies.find((cell) => board[cell] === 0) ?? null
  }

  if (board[CENTER] === 0) return CENTER
  return null
}
