<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { ChevronLeft, ChevronRight, Pause, Play, X } from 'lucide-vue-next'
import { BLACK, WHITE, type Move } from '../game/types'
import { moveLabel } from '../composables/useMatch'
import { t } from '../i18n'
import StoneDot from './StoneDot.vue'

const props = defineProps<{
  moves: Move[]
  cursor: number
  playing: boolean
  showNumbers: boolean
}>()

const emit = defineEmits<{
  seek: [index: number]
  step: [delta: number]
  auto: []
  exit: []
  hide: []
  'toggle-numbers': []
}>()

const listRef = ref<HTMLDivElement | null>(null)

const rows = computed(() => {
  const out: Array<{ number: number; black: Move | null; white: Move | null }> = []
  for (let i = 0; i < props.moves.length; i += 2) {
    out.push({
      number: i / 2 + 1,
      black: props.moves[i] ?? null,
      white: props.moves[i + 1] ?? null,
    })
  }
  return out
})

function cellClass(ply: number): string {
  if (ply === props.cursor) {
    return 'bg-white text-ink ring-1 ring-inset ring-rose/45'
  }
  if (ply < props.cursor) {
    return 'text-ink/85 hover:bg-white/70'
  }
  return 'text-inksoft/45 hover:bg-white/60'
}

function scrollToCursor(cursor: number): void {
  const list = listRef.value
  if (!list || cursor <= 0) return
  const row = Math.floor((cursor - 1) / 2)
  const element = list.querySelector<HTMLElement>(`[data-row="${row}"]`)
  element?.scrollIntoView({ block: 'nearest' })
}

watch(
  () => props.cursor,
  (cursor) => scrollToCursor(cursor),
)

onMounted(() => {
  nextTick(() => scrollToCursor(props.cursor))
})
</script>

<template>
  <section
    class="island rise absolute inset-x-3 bottom-3 z-40 flex max-h-[46vh] flex-col overflow-hidden bg-white/90 p-3 lg:inset-x-auto lg:bottom-28 lg:right-6 lg:top-28 lg:max-h-none lg:w-[17.5rem] lg:p-4"
  >
    <header class="flex shrink-0 items-start justify-between gap-2">
      <div class="min-w-0">
        <p class="font-display text-[0.95rem] leading-tight">{{ t('replay.title') }}</p>
        <p class="mt-0.5 text-[0.6rem] uppercase tracking-[0.18em] text-inksoft">
          {{ t('replay.step', { n: cursor, total: moves.length }) }}
        </p>
      </div>
      <div class="flex shrink-0 items-center gap-1">
        <button
          type="button"
          role="switch"
          :aria-checked="showNumbers"
          class="flex items-center gap-1.5 rounded-full bg-white/70 px-2 py-1 text-[0.6rem] text-inksoft transition hover:text-ink"
          @click="emit('toggle-numbers')"
        >
          <span>{{ t('replay.numbers') }}</span>
          <span
            class="relative h-3.5 w-6 rounded-full transition-colors"
            :class="showNumbers ? 'bg-ink' : 'bg-ink/15'"
          >
            <span
              class="absolute left-0.5 top-0.5 h-2.5 w-2.5 rounded-full bg-white transition-transform"
              :class="showNumbers ? 'translate-x-2.5' : ''"
            />
          </span>
        </button>
        <button
          type="button"
          class="icon-btn shrink-0"
          :title="t('replay.hide')"
          :aria-label="t('replay.hide')"
          @click="emit('hide')"
        >
          <X :size="17" :stroke-width="1.7" />
        </button>
      </div>
    </header>

    <div
      class="mt-1.5 grid shrink-0 grid-cols-[1.6rem_1fr_1fr] items-center gap-1 border-b border-ink/10 px-1.5 pb-1 text-[0.55rem] uppercase tracking-[0.12em] text-inksoft"
    >
      <span>#</span>
      <span class="flex items-center gap-1">
        <StoneDot :player="BLACK" :size="9" :glow="false" />
      </span>
      <span class="flex items-center gap-1">
        <StoneDot :player="WHITE" :size="9" :glow="false" />
      </span>
    </div>

    <div ref="listRef" class="scroll-slim mt-1 min-h-0 flex-1 scroll-py-1 overflow-y-auto py-1 pr-1">
      <div
        v-for="row in rows"
        :key="row.number"
        :data-row="row.number - 1"
        class="grid scroll-mt-1 grid-cols-[1.6rem_1fr_1fr] items-center gap-1 rounded-lg px-1.5"
      >
        <button
          type="button"
          class="py-1 text-left text-[0.58rem] tabular-nums text-inksoft transition hover:text-ink"
          @click="emit('seek', row.white ? row.number * 2 : row.number * 2 - 1)"
        >
          {{ row.number }}
        </button>

        <button
          v-if="row.black"
          type="button"
          class="flex items-center gap-1 rounded-md px-1.5 py-1.5 text-left text-[0.68rem] tabular-nums transition"
          :class="cellClass(row.number * 2 - 1)"
          @click="emit('seek', row.number * 2 - 1)"
        >
          <StoneDot :player="BLACK" :size="10" :glow="false" />
          <span>{{ moveLabel(row.black.index) }}</span>
        </button>
        <span v-else class="px-1.5 py-1 text-[0.62rem] text-inksoft/35">—</span>

        <button
          v-if="row.white"
          type="button"
          class="flex items-center gap-1 rounded-md px-1.5 py-1.5 text-left text-[0.68rem] tabular-nums transition"
          :class="cellClass(row.number * 2)"
          @click="emit('seek', row.number * 2)"
        >
          <StoneDot :player="WHITE" :size="10" :glow="false" />
          <span>{{ moveLabel(row.white.index) }}</span>
        </button>
        <span v-else />
      </div>
    </div>

    <footer class="mt-2 flex shrink-0 items-center justify-between gap-1">
      <div class="flex items-center gap-0.5">
        <button
          type="button"
          class="icon-btn"
          :disabled="cursor <= 0"
          @click="emit('step', -1)"
        >
          <ChevronLeft :size="18" :stroke-width="1.7" />
        </button>
        <button
          type="button"
          class="icon-btn"
          :disabled="cursor >= moves.length"
          @click="emit('step', 1)"
        >
          <ChevronRight :size="18" :stroke-width="1.7" />
        </button>
        <button
          type="button"
          class="ml-1 inline-flex items-center gap-1.5 rounded-full bg-ink px-3 py-1.5 text-[0.66rem] text-white transition hover:bg-[#22333a]"
          @click="emit('auto')"
        >
          <component :is="playing ? Pause : Play" :size="12" />
          {{ playing ? t('replay.pause') : t('replay.play') }}
        </button>
      </div>
      <button
        type="button"
        class="shrink-0 text-[0.64rem] text-inksoft underline-offset-4 transition hover:text-ink hover:underline"
        @click="emit('exit')"
      >
        {{ t('replay.exit') }}
      </button>
    </footer>
  </section>
</template>
