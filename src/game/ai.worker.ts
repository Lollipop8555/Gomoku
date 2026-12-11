import { GomokuEngine, type SearchResult } from './ai'
import type { Difficulty, Move } from './types'

export interface AiRequest {
  id: number
  moves: Move[]
  player: 1 | 2
  difficulty: Difficulty
}

export interface AiResponse extends SearchResult {
  id: number
}

const engine = new GomokuEngine()

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<AiRequest>) => void) | null
  postMessage: (message: AiResponse) => void
}

scope.onmessage = (event) => {
  const { id, moves, player, difficulty } = event.data

  engine.reset()
  for (const move of moves) engine.play(move.index, move.player)

  const result = engine.bestMove(player, difficulty)
  scope.postMessage({ id, ...result })
}
