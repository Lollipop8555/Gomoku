import { computed, ref } from 'vue'
import {
  BLACK,
  BOARD_SIZE,
  CELL_COUNT,
  WHITE,
  type Difficulty,
  type GameMode,
  type GameResult,
  type Move,
  type Player,
} from '../game/types'
import { createBoard, isInside, moveError, winningLine } from '../game/rules'
import { DIFFICULTY_SETTINGS } from '../game/difficulty'
import type { AiRequest, AiResponse } from '../game/ai.worker'
import {
  createSnapshot,
  parseSnapshot,
  type SavedGame,
  type SideChoice,
} from '../game/snapshot'
import {
  addResult,
  parseRecords,
  serializeRecords,
  type Records,
} from '../game/stats'
import { t } from '../i18n'

export type { SavedGame, SideChoice }

const SETTINGS_KEY = 'gomoku.settings'
const SNAPSHOT_KEY = 'gomoku.game.v1'
const SESSION_KEY = 'gomoku.session'
const RECORDS_KEY = 'gomoku.records.v1'

interface PersistedSettings {
  mode: GameMode
  difficulty: Difficulty
  side: SideChoice
}

function loadSettings(): PersistedSettings {
  const fallback: PersistedSettings = {
    mode: 'pve',
    difficulty: 'normal',
    side: 'black',
  }
  try {
    const raw = localStorage.getItem(SETTINGS_KEY)
    if (!raw) return fallback
    const parsed = JSON.parse(raw) as Partial<PersistedSettings>
    return {
      mode: parsed.mode === 'pvp' ? 'pvp' : 'pve',
      difficulty:
        parsed.difficulty === 'easy' || parsed.difficulty === 'hard'
          ? parsed.difficulty
          : 'normal',
      side:
        parsed.side === 'white' || parsed.side === 'random'
          ? parsed.side
          : 'black',
    }
  } catch {
    return fallback
  }
}

const saved = loadSettings()

export const phase = ref<'home' | 'playing' | 'ended'>('home')
export const mode = ref<GameMode>(saved.mode)
export const difficulty = ref<Difficulty>(saved.difficulty)
export const sideChoice = ref<SideChoice>(saved.side)
export const humanColor = ref<Player>(BLACK)

export const moves = ref<Move[]>([])
export const preselect = ref<number | null>(null)
export const thinking = ref(false)
export const result = ref<GameResult | null>(null)
export const notice = ref('')

export const replayActive = ref(false)
export const replayCursor = ref(0)
export const replayPlaying = ref(false)

// Declared here (not with the worker) because hydration runs at module init
// and may stop it before the rest of the module is evaluated.
let replayTimer: ReturnType<typeof setInterval> | undefined

/** Last persisted match, used by the home screen for the "continue" card. */
export const savedGame = ref<SavedGame | null>(null)

/** Win/loss record per engine strength. */
export const records = ref<Records>(readRecords())

let recordedThisGame = false

export const turn = computed<Player>(() =>
  moves.value.length % 2 === 0 ? BLACK : WHITE,
)

export const replayMoves = computed(() =>
  replayActive.value ? moves.value.slice(0, replayCursor.value) : moves.value,
)

export const board = computed(() => {
  const next = createBoard()
  for (const move of replayMoves.value) next[move.index] = move.player
  return next
})

export const lastMove = computed<number | null>(() => {
  const list = replayMoves.value
  return list.length ? list[list.length - 1].index : null
})

export const winLine = computed<number[]>(() => {
  const index = lastMove.value
  if (index === null) return []
  return winningLine(board.value, index) ?? []
})

export const humanTurn = computed(
  () => mode.value === 'pvp' || turn.value === humanColor.value,
)

export const interactive = computed(
  () =>
    phase.value === 'playing' &&
    !replayActive.value &&
    !thinking.value &&
    humanTurn.value,
)

export const canUndo = computed(
  () => !replayActive.value && moves.value.length > 0,
)

export const placedCount = computed(() => replayMoves.value.length)

const LETTERS = 'ABCDEFGHJKLMNOP'

export function moveLabel(index: number): string {
  const row = Math.floor(index / BOARD_SIZE)
  const col = index % BOARD_SIZE
  return `${LETTERS[col] ?? '?'}${BOARD_SIZE - row}`
}

/* ------------------------------------------------------------------ */
/* Persistence                                                        */
/* ------------------------------------------------------------------ */

function readSession(): boolean {
  try {
    return sessionStorage.getItem(SESSION_KEY) === '1'
  } catch {
    return false
  }
}

function markSession(active: boolean): void {
  try {
    if (active) sessionStorage.setItem(SESSION_KEY, '1')
    else sessionStorage.removeItem(SESSION_KEY)
  } catch {
    /* ignore */
  }
}

function readSnapshot(): SavedGame | null {
  try {
    return parseSnapshot(localStorage.getItem(SNAPSHOT_KEY))
  } catch {
    return null
  }
}

function readRecords(): Records {
  try {
    return parseRecords(localStorage.getItem(RECORDS_KEY))
  } catch {
    return parseRecords(null)
  }
}

function saveRecords(): void {
  try {
    localStorage.setItem(RECORDS_KEY, serializeRecords(records.value))
  } catch {
    /* ignore */
  }
}

function hydrate(snapshot: SavedGame): void {
  mode.value = snapshot.mode
  difficulty.value = snapshot.difficulty
  sideChoice.value = snapshot.side
  humanColor.value = snapshot.humanColor
  moves.value = snapshot.moves.map((move) => ({ ...move }))
  result.value = snapshot.result
  phase.value = snapshot.phase
  preselect.value = null
  replayActive.value = false
  replayCursor.value = snapshot.moves.length
  recordedThisGame = false
  stopReplayTimer()
}

function saveSnapshot(): void {
  if (!moves.value.length) {
    clearSnapshot()
    return
  }
  const data = createSnapshot({
    mode: mode.value,
    difficulty: difficulty.value,
    side: sideChoice.value,
    humanColor: humanColor.value,
    moves: moves.value,
    phase: phase.value,
    result: result.value,
  })
  if (!data) {
    clearSnapshot()
    return
  }
  savedGame.value = data
  try {
    localStorage.setItem(SNAPSHOT_KEY, JSON.stringify(data))
  } catch {
    /* storage may be full or unavailable */
  }
}

function clearSnapshot(): void {
  savedGame.value = null
  try {
    localStorage.removeItem(SNAPSHOT_KEY)
  } catch {
    /* ignore */
  }
}

const restored = readSnapshot()
if (restored) {
  if (restored.phase === 'ended') {
    // A finished game is settled: never offer to "continue" it.
    try {
      localStorage.removeItem(SNAPSHOT_KEY)
    } catch {
      /* ignore */
    }
  } else {
    savedGame.value = restored
    if (readSession()) {
      try {
        hydrate(restored)
      } catch {
        // Never let a corrupt snapshot blank the app.
        phase.value = 'home'
      }
    }
  }
}

/* ------------------------------------------------------------------ */
/* Engine worker                                                      */
/* ------------------------------------------------------------------ */

let worker: Worker | null = null
let requestSeq = 0
let aiToken = 0
let noticeTimer: ReturnType<typeof setTimeout> | undefined
const waiters = new Map<number, (response: AiResponse) => void>()

function ensureWorker(): Worker {
  if (worker) return worker
  worker = new Worker(new URL('../game/ai.worker.ts', import.meta.url), {
    type: 'module',
  })
  worker.onmessage = (event: MessageEvent<AiResponse>) => {
    const resolve = waiters.get(event.data.id)
    if (resolve) {
      waiters.delete(event.data.id)
      resolve(event.data)
    }
  }
  // Never leave the table hanging: a crashed worker falls back to a random
  // legal move instead of blocking the game in the "thinking" state.
  worker.onerror = () => {
    const failed = [...waiters.entries()]
    waiters.clear()
    for (const [id, resolve] of failed) {
      resolve({ id, move: -1, score: 0, depth: 0, nodes: 0, timeMs: 0 })
    }
  }
  return worker
}

function requestMove(
  snapshot: Move[],
  player: Player,
): Promise<AiResponse | null> {
  const engine = ensureWorker()
  const id = ++requestSeq
  return new Promise((resolve) => {
    waiters.set(id, resolve)
    const payload: AiRequest = {
      id,
      moves: snapshot.map((move) => ({ ...move })),
      player,
      difficulty: difficulty.value,
    }
    engine.postMessage(payload)
  })
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function cancelThinking(): void {
  aiToken += 1
  thinking.value = false
}

/* ------------------------------------------------------------------ */
/* Helpers                                                            */
/* ------------------------------------------------------------------ */

export function setNotice(message: string, ms = 2600): void {
  notice.value = message
  if (noticeTimer) clearTimeout(noticeTimer)
  noticeTimer = setTimeout(() => {
    notice.value = ''
  }, ms)
}

function persist(): void {
  try {
    localStorage.setItem(
      SETTINGS_KEY,
      JSON.stringify({
        mode: mode.value,
        difficulty: difficulty.value,
        side: sideChoice.value,
      }),
    )
  } catch {
    /* ignore */
  }
}

export function chooseMode(value: GameMode): void {
  mode.value = value
  persist()
}

export function chooseDifficulty(value: Difficulty): void {
  difficulty.value = value
  persist()
}

export function chooseSide(value: SideChoice): void {
  sideChoice.value = value
  persist()
}

function hasStoneNearby(cells: Int8Array, index: number): boolean {
  const row = Math.floor(index / BOARD_SIZE)
  const col = index % BOARD_SIZE
  for (let dr = -1; dr <= 1; dr += 1) {
    for (let dc = -1; dc <= 1; dc += 1) {
      if (!dr && !dc) continue
      const r = row + dr
      const c = col + dc
      if (isInside(r, c) && cells[r * BOARD_SIZE + c] !== 0) return true
    }
  }
  return false
}

function randomLegalMove(player: Player): number | null {
  const cells = board.value
  const empty: number[] = []
  for (let index = 0; index < CELL_COUNT; index += 1) {
    if (moveError(cells, index, player) === null) empty.push(index)
  }
  if (!empty.length) return null
  const near = empty.filter((index) => hasStoneNearby(cells, index))
  const pool = near.length ? near : empty
  return pool[Math.floor(Math.random() * pool.length)]
}

/* ------------------------------------------------------------------ */
/* Match flow                                                         */
/* ------------------------------------------------------------------ */

function recordResult(winner: Player | 0): void {
  if (mode.value !== 'pve' || recordedThisGame) return
  recordedThisGame = true
  const outcome = winner === 0 ? 'draw' : winner === humanColor.value ? 'win' : 'loss'
  records.value = addResult(records.value, difficulty.value, outcome)
  saveRecords()
}

function commit(index: number, player: Player): void {
  moves.value.push({ index, player })
  preselect.value = null

  const line = winningLine(board.value, index)
  if (line) {
    result.value = { winner: player, line }
    phase.value = 'ended'
  } else if (moves.value.length === CELL_COUNT) {
    result.value = { winner: 0, line: [] }
    phase.value = 'ended'
  }

  if (phase.value === 'ended') {
    // Settle the match: count it, then drop the resumable snapshot.
    recordResult(result.value?.winner ?? 0)
    markSession(false)
    clearSnapshot()
    return
  }

  saveSnapshot()
  void maybeStartAiTurn()
}

async function maybeStartAiTurn(): Promise<void> {
  if (mode.value !== 'pve' || phase.value !== 'playing') return
  if (turn.value === humanColor.value) return
  if (thinking.value) return

  const token = ++aiToken
  const player = turn.value
  const snapshot = moves.value.slice()
  thinking.value = true

  const [response] = await Promise.all([
    requestMove(snapshot, player),
    wait(DIFFICULTY_SETTINGS[difficulty.value].minDelayMs),
  ])

  if (token !== aiToken) return
  thinking.value = false
  if (phase.value !== 'playing') return

  let move = response && response.move >= 0 ? response.move : -1
  if (move < 0 || moveError(board.value, move, player) !== null) {
    const fallback = randomLegalMove(player)
    if (fallback === null) return
    move = fallback
    if (response) setNotice(t('notice.engine'))
  }

  commit(move, player)
}

export function startGame(): void {
  cancelThinking()
  exitReplay()
  clearSnapshot()
  recordedThisGame = false

  humanColor.value =
    sideChoice.value === 'random'
      ? Math.random() < 0.5
        ? BLACK
        : WHITE
      : sideChoice.value === 'black'
        ? BLACK
        : WHITE

  moves.value = []
  preselect.value = null
  result.value = null
  phase.value = 'playing'
  persist()
  markSession(true)
  void maybeStartAiTurn()
}

export function restart(): void {
  if (phase.value === 'home') {
    startGame()
    return
  }
  cancelThinking()
  exitReplay()
  recordedThisGame = false

  moves.value = []
  preselect.value = null
  result.value = null
  phase.value = 'playing'
  markSession(true)
  saveSnapshot()
  void maybeStartAiTurn()
}

export function backToHome(): void {
  cancelThinking()
  exitReplay()
  preselect.value = null
  phase.value = 'home'
  markSession(false)
  // Only an unfinished game is worth continuing; a decided one is settled.
  if (result.value) clearSnapshot()
  else saveSnapshot()
}

export function resumeGame(): void {
  const snapshot = savedGame.value
  if (!snapshot || !snapshot.moves.length || snapshot.phase !== 'playing') return
  cancelThinking()
  hydrate(snapshot)
  markSession(true)
  void maybeStartAiTurn()
}

export function undo(): void {
  if (!canUndo.value) return
  if (thinking.value) cancelThinking()

  moves.value.pop()
  while (
    mode.value === 'pve' &&
    moves.value.length > 0 &&
    turn.value !== humanColor.value
  ) {
    moves.value.pop()
  }

  preselect.value = null
  result.value = null
  phase.value = 'playing'
  markSession(true)
  saveSnapshot()
  void maybeStartAiTurn()
}

/** First tap preselects a point, the second tap on it places the stone. */
export function pick(index: number): void {
  if (!interactive.value) return

  const player = turn.value
  const error = moveError(board.value, index, player)
  if (error === 'occupied') {
    preselect.value = null
    return
  }
  if (error === 'forbidden') {
    preselect.value = null
    setNotice(t('hint.forbidden'))
    return
  }

  if (preselect.value === index) {
    preselect.value = null
    commit(index, player)
    return
  }
  preselect.value = index
}

export function clearPreselect(): void {
  preselect.value = null
}

/** Re-arm the engine after a pause such as leaving the replay view. */
export function resumeTurn(): void {
  void maybeStartAiTurn()
}

/* ------------------------------------------------------------------ */
/* Replay                                                             */
/* ------------------------------------------------------------------ */

export function stopReplayTimer(): void {
  if (replayTimer) {
    clearInterval(replayTimer)
    replayTimer = undefined
  }
  replayPlaying.value = false
}

export function enterReplay(): void {
  if (!moves.value.length) {
    setNotice(t('replay.empty'))
    return
  }
  cancelThinking()
  preselect.value = null
  replayActive.value = true
  replayCursor.value = moves.value.length
  stopReplayTimer()
}

export function exitReplay(): void {
  stopReplayTimer()
  replayActive.value = false
  replayCursor.value = moves.value.length
}

export function stepReplay(delta: number): void {
  stopReplayTimer()
  replayCursor.value = Math.min(
    moves.value.length,
    Math.max(0, replayCursor.value + delta),
  )
}

export function seekReplay(index: number): void {
  replayCursor.value = Math.min(moves.value.length, Math.max(0, index))
}

export function toggleAutoReplay(): void {
  if (!replayActive.value) return
  if (replayPlaying.value) {
    stopReplayTimer()
    return
  }
  if (replayCursor.value >= moves.value.length) replayCursor.value = 0
  replayPlaying.value = true
  replayTimer = setInterval(() => {
    if (replayCursor.value >= moves.value.length) {
      stopReplayTimer()
      return
    }
    replayCursor.value += 1
  }, 620)
}

export function dispose(): void {
  cancelThinking()
  stopReplayTimer()
  if (noticeTimer) clearTimeout(noticeTimer)
  worker?.terminate()
  worker = null
  waiters.clear()
}
