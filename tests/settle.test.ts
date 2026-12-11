import './helpers/storage'
import { describe, expect, it } from 'vitest'
import {
  difficulty,
  humanColor,
  mode,
  moves,
  phase,
  pick,
  records,
  result,
  savedGame,
  startGame,
  undo,
} from '../src/composables/useMatch'
import { BLACK, WHITE, type Player } from '../src/game/types'
import { indexOf } from '../src/game/rules'

const at = (r: number, c: number) => indexOf(r, c)

function position(blackRow: number, blackCols: number[]) {
  const black: Array<[number, number]> = blackCols.map((c) => [blackRow, c])
  const white: Array<[number, number]> = [[10, 10], [10, 11], [11, 10], [11, 11]]
  const list: Array<{ index: number; player: Player }> = []
  for (let i = 0; i < 4; i += 1) {
    list.push({ index: at(black[i][0], black[i][1]), player: BLACK })
    if (white[i]) list.push({ index: at(white[i][0], white[i][1]), player: WHITE })
  }
  return list
}

describe('settling a match', () => {
  function winGame() {
    startGame()
    mode.value = 'pve'
    difficulty.value = 'normal'
    humanColor.value = BLACK
    phase.value = 'playing'
    result.value = null
    moves.value = position(7, [3, 4, 5, 6])

    const target = at(7, 7)
    pick(target)
    pick(target)
  }

  it('counts a win and drops the resumable snapshot', () => {
    const before = records.value.normal.wins
    winGame()

    expect(phase.value).toBe('ended')
    expect(result.value?.winner).toBe(BLACK)
    expect(records.value.normal.wins).toBe(before + 1)
    expect(savedGame.value).toBeNull()
    expect(localStorage.getItem('gomoku.game.v1')).toBeNull()
  })

  it('reopens the game on undo without counting twice', () => {
    winGame()
    const wins = records.value.normal.wins

    undo()
    expect(phase.value).toBe('playing')
    expect(result.value).toBeNull()
    expect(savedGame.value?.moves.length).toBe(8)
    expect(records.value.normal.wins).toBe(wins)
  })

  it('does not count two-player games', () => {
    startGame()
    mode.value = 'pvp'
    humanColor.value = BLACK
    phase.value = 'playing'
    result.value = null
    moves.value = position(7, [3, 4, 5, 6])
    const wins = records.value.normal.wins

    const target = at(7, 7)
    pick(target)
    pick(target)

    expect(phase.value).toBe('ended')
    expect(records.value.normal.wins).toBe(wins)
  })
})
