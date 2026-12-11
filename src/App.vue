<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import {
  CircleHelp,
  House,
  ListOrdered,
  Minus,
  Plus,
  RotateCcw,
  Scan,
  Undo2,
} from 'lucide-vue-next'
import BoardStage from './components/BoardStage.vue'
import HomeScreen from './components/HomeScreen.vue'
import LogoMark from './components/LogoMark.vue'
import ReplayPanel from './components/ReplayPanel.vue'
import RulesPanel from './components/RulesPanel.vue'
import StoneDot from './components/StoneDot.vue'
import {
  backToHome,
  board,
  canUndo,
  chooseDifficulty,
  chooseMode,
  chooseSide,
  clearPreselect,
  difficulty,
  dispose,
  enterReplay,
  exitReplay,
  humanTurn,
  interactive,
  lastMove,
  mode,
  moves,
  notice,
  phase,
  pick,
  placedCount,
  preselect,
  replayActive,
  replayCursor,
  replayMoves,
  replayPlaying,
  records,
  restart,
  resumeGame,
  resumeTurn,
  result,
  savedGame,
  seekReplay,
  sideChoice,
  startGame,
  stepReplay,
  thinking,
  toggleAutoReplay,
  turn,
  undo,
  winLine,
} from './composables/useMatch'
import { BLACK, WHITE } from './game/types'
import { t } from './i18n'

const stageRef = ref<{ zoomBy: (factor: number) => void; resetView: () => void } | null>(
  null,
)
const rulesOpen = ref(false)
const showNumbers = ref(false)
const replayPanelOpen = ref(false)

const stoneNumbers = computed(() => {
  const map = new Map<number, number>()
  replayMoves.value.forEach((move, index) => map.set(move.index, index + 1))
  return map
})

const resumableGame = computed(() =>
  savedGame.value && savedGame.value.phase === 'playing' ? savedGame.value : null,
)

const savedSummary = computed(() => {
  const snapshot = resumableGame.value
  if (!snapshot) return ''
  return t('home.resumeMeta', {
    n: snapshot.moves.length,
    mode: snapshot.mode === 'pve' ? t('home.pve') : t('home.pvp'),
  })
})

const statusText = computed(() => {
  if (thinking.value) return t('status.thinking')
  if (mode.value === 'pve') {
    return humanTurn.value ? t('status.yourTurn') : t('status.thinking')
  }
  return turn.value === BLACK ? t('status.blackTurn') : t('status.whiteTurn')
})

const resultText = computed(() => {
  if (result.value?.winner === BLACK) return t('result.black')
  if (result.value?.winner === WHITE) return t('result.white')
  return t('result.draw')
})

function startNewGame(): void {
  showNumbers.value = false
  replayPanelOpen.value = false
  startGame()
}

function restartGame(): void {
  showNumbers.value = false
  replayPanelOpen.value = false
  restart()
}

function goHome(): void {
  showNumbers.value = false
  replayPanelOpen.value = false
  backToHome()
}

function openReplay(): void {
  enterReplay()
  if (replayActive.value) replayPanelOpen.value = true
}

function toggleRecord(): void {
  if (!replayActive.value) {
    openReplay()
    return
  }
  // Hiding the panel keeps the replay position and the move numbers visible.
  replayPanelOpen.value = !replayPanelOpen.value
}

function closeReplay(): void {
  exitReplay()
  replayPanelOpen.value = false
  resumeTurn()
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key !== 'Escape') return
  if (rulesOpen.value) {
    rulesOpen.value = false
    return
  }
  if (replayActive.value) {
    closeReplay()
    return
  }
  clearPreselect()
}

onMounted(() => {
  window.addEventListener('keydown', onKeydown)
  // A refresh during the engine's turn should pick the game back up.
  if (phase.value === 'playing') resumeTurn()
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  dispose()
})
</script>

<template>
  <div class="relative h-full w-full overflow-hidden">
    <!-- Monet water-light backdrop -->
    <div aria-hidden="true" class="pointer-events-none absolute inset-0">
      <div class="absolute -left-28 -top-32 h-[27rem] w-[27rem] rounded-full bg-pond/45 blur-3xl" />
      <div class="absolute -right-32 top-1/4 h-[26rem] w-[26rem] rounded-full bg-lily/55 blur-3xl" />
      <div class="absolute bottom-[-8rem] left-1/4 h-[24rem] w-[30rem] rounded-full bg-sky/45 blur-3xl" />
      <div class="absolute inset-0 bg-[radial-gradient(circle_at_50%_18%,rgba(255,255,255,0.6),transparent_62%)]" />
    </div>

    <HomeScreen
      v-if="phase === 'home'"
      :mode="mode"
      :difficulty="difficulty"
      :side="sideChoice"
      :saved="resumableGame"
      :saved-label="savedSummary"
      :records="records"
      @update:mode="chooseMode"
      @update:difficulty="chooseDifficulty"
      @update:side="chooseSide"
      @start="startNewGame"
      @resume="resumeGame"
      @rules="rulesOpen = true"
    />

    <template v-else>
      <BoardStage
        ref="stageRef"
        :cells="board"
        :preselect="preselect"
        :last-move="lastMove"
        :win-line="winLine"
        :turn="turn"
        :interactive="interactive"
        :numbers="showNumbers ? stoneNumbers : null"
        :side-panel="replayActive && replayPanelOpen"
        @pick="pick"
        @clear="clearPreselect"
      />

      <!-- Top-left island: brand, back to start, record -->
      <header class="absolute left-4 top-4 z-20 sm:left-6 sm:top-6">
        <div class="island flex items-center gap-0.5 p-1.5 pl-3">
          <div class="mr-1 flex items-center gap-2.5">
            <LogoMark :size="28" />
            <span class="hidden font-display text-sm text-ink sm:block">
              {{ t('brand.name') }}
            </span>
          </div>

          <span class="mx-1 h-6 w-px bg-ink/10" aria-hidden="true" />

          <button
            type="button"
            class="icon-btn"
            :title="t('action.home')"
            :aria-label="t('action.home')"
            @click="goHome"
          >
            <House :size="18" :stroke-width="1.7" />
          </button>
          <button
            type="button"
            class="icon-btn"
            :title="t('action.record')"
            :aria-label="t('action.record')"
            :disabled="!moves.length"
            @click="toggleRecord"
          >
            <ListOrdered :size="18" :stroke-width="1.7" />
          </button>
        </div>
      </header>

      <!-- Result -->
      <div
        v-if="phase === 'ended' && !replayActive && result"
        class="pointer-events-none absolute inset-x-0 top-[5.5rem] z-20 flex justify-center px-4 sm:top-24"
      >
        <div class="island rise pointer-events-auto flex items-center gap-4 px-5 py-3.5">
          <StoneDot v-if="result.winner !== 0" :player="result.winner" :size="26" />
          <div class="leading-tight">
            <p class="font-display text-lg">{{ resultText }}</p>
            <p class="mt-0.5 text-[0.6rem] uppercase tracking-[0.18em] text-inksoft">
              {{ t('status.moves', { n: moves.length }) }}
            </p>
          </div>
          <div class="flex items-center gap-1.5">
            <button
              type="button"
              class="rounded-full bg-ink px-3.5 py-2 text-xs text-white transition hover:bg-[#22333a]"
              @click="restartGame"
            >
              {{ t('result.again') }}
            </button>
            <button type="button" class="icon-btn" @click="toggleRecord">
              <ListOrdered :size="17" :stroke-width="1.7" />
            </button>
          </div>
        </div>
      </div>

      <!-- Hint / toast -->
      <div
        class="pointer-events-none absolute inset-x-0 bottom-[6.4rem] z-30 flex justify-center px-4"
      >
        <p v-if="notice" class="island island-tight fade px-4 py-2 text-xs text-ink/85">
          {{ notice }}
        </p>
        <p
          v-else-if="preselect !== null"
          class="island island-tight fade px-4 py-2 text-xs text-inksoft"
        >
          {{ t('hint.confirm') }}
        </p>
      </div>

      <!-- Bottom-left status, bottom-right controls -->
      <div
        class="absolute inset-x-3 bottom-3 z-20 sm:inset-x-6 sm:bottom-6"
        :class="replayActive ? 'hidden lg:block' : ''"
      >
        <div class="flex items-end justify-between gap-2.5">
          <div class="island flex items-center gap-2.5 px-3 py-2.5 sm:gap-3 sm:px-4 sm:py-3">
            <StoneDot :player="turn" :size="24" />
            <div class="leading-tight">
              <p class="text-[0.76rem] text-ink sm:text-[0.8rem]">{{ statusText }}</p>
              <p class="mt-0.5 hidden text-[0.6rem] uppercase tracking-[0.18em] text-inksoft sm:block">
                {{ t('status.moves', { n: placedCount }) }} ·
                {{ t('status.renju') }}
              </p>
            </div>
          </div>

          <div class="island flex items-center gap-0.5 p-1.5">
            <button
              type="button"
              class="icon-btn"
              :title="t('action.undo')"
              :aria-label="t('action.undo')"
              :disabled="!canUndo"
              @click="undo"
            >
              <Undo2 :size="18" :stroke-width="1.7" />
            </button>
            <button
              type="button"
              class="icon-btn"
              :title="t('action.restart')"
              :aria-label="t('action.restart')"
              :disabled="!moves.length"
              @click="restartGame"
            >
              <RotateCcw :size="18" :stroke-width="1.7" />
            </button>
            <button
              type="button"
              class="icon-btn"
              :title="t('action.rules')"
              :aria-label="t('action.rules')"
              @click="rulesOpen = true"
            >
              <CircleHelp :size="18" :stroke-width="1.7" />
            </button>
            <div class="mx-1 hidden h-6 w-px bg-ink/10 sm:block" aria-hidden="true" />
            <button
              type="button"
              class="icon-btn hidden sm:inline-flex"
              :title="t('action.zoomIn')"
              :aria-label="t('action.zoomIn')"
              @click="stageRef?.zoomBy(1.25)"
            >
              <Plus :size="18" :stroke-width="1.7" />
            </button>
            <button
              type="button"
              class="icon-btn hidden sm:inline-flex"
              :title="t('action.zoomOut')"
              :aria-label="t('action.zoomOut')"
              @click="stageRef?.zoomBy(0.8)"
            >
              <Minus :size="18" :stroke-width="1.7" />
            </button>
            <button
              type="button"
              class="icon-btn hidden sm:inline-flex"
              :title="t('action.resetView')"
              :aria-label="t('action.resetView')"
              @click="stageRef?.resetView()"
            >
              <Scan :size="18" :stroke-width="1.7" />
            </button>
          </div>
        </div>
      </div>

      <ReplayPanel
        v-if="replayActive && replayPanelOpen"
        :moves="moves"
        :cursor="replayCursor"
        :playing="replayPlaying"
        :show-numbers="showNumbers"
        @seek="seekReplay"
        @step="stepReplay"
        @auto="toggleAutoReplay"
        @toggle-numbers="showNumbers = !showNumbers"
        @hide="replayPanelOpen = false"
        @exit="closeReplay"
      />
    </template>

    <RulesPanel v-if="rulesOpen" @close="rulesOpen = false" />
  </div>
</template>
