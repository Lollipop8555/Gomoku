<script setup lang="ts">
import { ref, watch } from 'vue'
import { ArrowRight, Languages, Play } from 'lucide-vue-next'
import { DIFFICULTY_ORDER } from '../game/difficulty'
import { BLACK, WHITE, type Difficulty, type GameMode } from '../game/types'
import type { SavedGame, SideChoice } from '../composables/useMatch'
import type { Records } from '../game/stats'
import { locale, setLocale, t } from '../i18n'
import LogoMark from './LogoMark.vue'
import StoneDot from './StoneDot.vue'

const props = defineProps<{
  mode: GameMode
  difficulty: Difficulty
  side: SideChoice
  saved: SavedGame | null
  savedLabel: string
  records: Records
}>()

const emit = defineEmits<{
  'update:mode': [value: GameMode]
  'update:difficulty': [value: Difficulty]
  'update:side': [value: SideChoice]
  start: []
  resume: []
  rules: []
}>()

const confirming = ref(false)

watch(
  () => props.saved,
  () => {
    confirming.value = false
  },
)

function handleStart(): void {
  if (props.saved) {
    confirming.value = true
    return
  }
  emit('start')
}

const DIFFICULTY_KEYS = {
  easy: ['diff.easy', 'diff.easyDesc'],
  normal: ['diff.normal', 'diff.normalDesc'],
  hard: ['diff.hard', 'diff.hardDesc'],
} as const

const SIDE_KEYS = {
  black: 'home.black',
  white: 'home.white',
  random: 'home.random',
} as const
</script>

<template>
  <div class="home-scroll flex h-full flex-col px-3 py-3 sm:px-6 sm:py-5">
    <header class="mx-auto flex w-full max-w-4xl shrink-0 items-center justify-between gap-2">
      <div class="island flex items-center gap-2.5 px-3 py-2 sm:gap-3 sm:px-4 sm:py-2.5">
        <LogoMark :size="30" />
        <div class="leading-none">
          <p class="font-display text-[0.9rem] text-ink sm:text-[0.95rem]">
            {{ t('brand.name') }}
          </p>
          <p class="mt-1 hidden text-[0.56rem] uppercase tracking-[0.22em] text-inksoft sm:block">
            {{ t('brand.sub') }}
          </p>
        </div>
      </div>

      <div class="island flex items-center gap-0.5 p-1 sm:p-1.5">
        <Languages
          :size="15"
          :stroke-width="1.7"
          class="ml-1.5 mr-0.5 hidden text-inksoft sm:block"
        />
        <button
          type="button"
          class="seg px-2.5 py-1 text-[0.66rem] sm:px-3 sm:py-1.5 sm:text-[0.7rem]"
          :data-active="locale === 'zh'"
          @click="setLocale('zh')"
        >
          {{ t('lang.zh') }}
        </button>
        <button
          type="button"
          class="seg px-2.5 py-1 text-[0.66rem] sm:px-3 sm:py-1.5 sm:text-[0.7rem]"
          :data-active="locale === 'en'"
          @click="setLocale('en')"
        >
          {{ t('lang.en') }}
        </button>
      </div>
    </header>

    <main class="flex min-h-0 flex-1 items-center justify-center py-2 sm:py-4">
      <section class="island rise grid w-full max-w-4xl overflow-hidden md:grid-cols-[1.04fr_0.96fr]">
        <div class="relative flex flex-col justify-center overflow-hidden px-5 pb-3 pt-4 sm:px-8 sm:pb-8 sm:pt-8">

          <p class="pill relative hidden sm:inline-flex">{{ t('home.kicker') }}</p>
          <h1
            class="relative mt-0 font-display text-[1.95rem] leading-[1.05] text-ink sm:mt-5 sm:text-5xl"
          >
            {{ t('brand.name') }}
          </h1>
          <p class="relative mt-1.5 font-display text-[0.85rem] text-ink/70 sm:mt-3 sm:text-lg">
            {{ t('home.tagline') }}
          </p>
          <p class="relative mt-2 hidden max-w-sm text-[0.8rem] leading-relaxed text-inksoft sm:block">
            {{ t('home.intro') }}
          </p>

          <div class="relative mt-4 hidden flex-wrap gap-1.5 lg:flex">
            <span class="pill">{{ t('home.badgeRenju') }}</span>
            <span class="pill">{{ t('home.badgeLocal') }}</span>
            <span class="pill">{{ t('home.badgeOffline') }}</span>
          </div>
        </div>

        <div
          class="flex flex-col border-t border-white/60 px-5 pb-4 pt-3 sm:px-7 sm:pb-7 sm:pt-5 md:border-l md:border-t-0"
        >
          <h2 class="font-display text-base text-ink sm:text-lg">{{ t('home.settings') }}</h2>

          <div class="mt-3">
            <p class="mb-1 text-[0.6rem] font-medium uppercase tracking-[0.18em] text-inksoft">
              {{ t('home.modeLabel') }}
            </p>
            <div class="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                class="seg px-2.5 py-1.5 text-left"
                :data-active="mode === 'pve'"
                @click="emit('update:mode', 'pve')"
              >
                <span class="block text-[0.8rem] font-medium">{{ t('home.pve') }}</span>
                <span class="mt-0.5 block truncate text-[0.6rem] text-inksoft">
                  {{ t('home.pveDesc') }}
                </span>
              </button>
              <button
                type="button"
                class="seg px-2.5 py-1.5 text-left"
                :data-active="mode === 'pvp'"
                @click="emit('update:mode', 'pvp')"
              >
                <span class="block text-[0.8rem] font-medium">{{ t('home.pvp') }}</span>
                <span class="mt-0.5 block truncate text-[0.6rem] text-inksoft">
                  {{ t('home.pvpDesc') }}
                </span>
              </button>
            </div>
          </div>

          <div v-if="mode === 'pve'" class="mt-3">
            <p class="mb-1 text-[0.6rem] font-medium uppercase tracking-[0.18em] text-inksoft">
              {{ t('home.difficulty') }}
            </p>
            <div class="grid grid-cols-3 gap-1.5">
              <button
                v-for="level in DIFFICULTY_ORDER"
                :key="level"
                type="button"
                class="seg flex flex-col items-center justify-center gap-0.5 px-2 py-2 text-center sm:items-start sm:py-1.5 sm:text-left"
                :data-active="difficulty === level"
                @click="emit('update:difficulty', level)"
              >
                <span class="text-[0.8rem] font-medium">{{ t(DIFFICULTY_KEYS[level][0]) }}</span>
                <span class="hidden text-[0.56rem] leading-snug text-inksoft sm:block">
                  {{ t(DIFFICULTY_KEYS[level][1]) }}
                </span>
              </button>
            </div>

            <div class="mt-2 flex flex-wrap items-center gap-1 text-[0.58rem]">
              <span class="uppercase tracking-[0.16em] text-inksoft">{{ t('home.record') }}</span>
              <span
                v-for="level in DIFFICULTY_ORDER"
                :key="level"
                class="rounded-full px-1.5 py-0.5 tabular-nums transition"
                :class="
                  difficulty === level
                    ? 'bg-white/90 text-ink ring-1 ring-reed/40'
                    : 'text-inksoft'
                "
              >
                <span class="text-inksoft">{{ t(DIFFICULTY_KEYS[level][0]) }}</span>
                {{ t('home.wins', { n: records[level].wins }) }}
                {{ t('home.losses', { n: records[level].losses }) }}
                <template v-if="records[level].draws">
                  {{ t('home.draws', { n: records[level].draws }) }}
                </template>
              </span>
            </div>
          </div>

          <div v-if="mode === 'pve'" class="mt-3">
            <p class="mb-1 text-[0.6rem] font-medium uppercase tracking-[0.18em] text-inksoft">
              {{ t('home.side') }}
            </p>
            <div class="flex flex-wrap gap-1.5">
              <button
                v-for="choice in (['black', 'white', 'random'] as SideChoice[])"
                :key="choice"
                type="button"
                class="seg flex items-center gap-1.5 px-2.5 py-1.5"
                :data-active="side === choice"
                @click="emit('update:side', choice)"
              >
                <StoneDot
                  v-if="choice !== 'random'"
                  :player="choice === 'black' ? BLACK : WHITE"
                  :size="13"
                />
                <span
                  v-else
                  class="h-[13px] w-[13px] rounded-full bg-gradient-to-br from-ink to-white ring-1 ring-black/10"
                />
                <span class="text-[0.72rem]">{{ t(SIDE_KEYS[choice]) }}</span>
              </button>
            </div>
          </div>

          <div class="mt-auto space-y-1.5 pt-4">
            <button
              v-if="saved"
              type="button"
              class="group flex w-full items-center gap-2.5 rounded-xl border border-reed/35 bg-white/70 px-2.5 py-2 text-left transition hover:bg-white"
              @click="emit('resume')"
            >
              <span class="flex h-8 w-8 items-center justify-center rounded-full bg-pond/50 text-ink">
                <Play :size="13" fill="currentColor" />
              </span>
              <span class="min-w-0 flex-1">
                <span class="block text-[0.8rem] text-ink">{{ t('home.resume') }}</span>
                <span class="block truncate text-[0.62rem] text-inksoft">{{ savedLabel }}</span>
              </span>
              <ArrowRight
                :size="14"
                class="shrink-0 text-inksoft transition group-hover:translate-x-0.5"
              />
            </button>

            <div v-if="confirming" class="rounded-xl bg-white/75 px-3 py-2">
              <p class="text-[0.66rem] leading-relaxed text-inksoft">{{ t('home.overwrite') }}</p>
              <div class="mt-1.5 flex gap-1.5">
                <button
                  type="button"
                  class="flex-1 rounded-lg bg-ink py-1.5 text-[0.7rem] text-white transition hover:bg-[#22333a]"
                  @click="emit('start')"
                >
                  {{ t('home.confirm') }}
                </button>
                <button
                  type="button"
                  class="rounded-lg bg-white/85 px-3 py-1.5 text-[0.7rem] text-inksoft transition hover:text-ink"
                  @click="confirming = false"
                >
                  {{ t('action.cancel') }}
                </button>
              </div>
            </div>
            <button
              v-else
              type="button"
              class="w-full rounded-xl bg-ink py-2.5 text-[0.82rem] font-medium tracking-wide text-white transition hover:bg-[#22333a] active:scale-[0.99]"
              @click="handleStart"
            >
              {{ t('home.start') }}
            </button>
          </div>
        </div>
      </section>
    </main>

    <footer class="mx-auto flex w-full max-w-4xl shrink-0 items-center justify-center gap-2 text-[0.6rem] text-inksoft">
      <span class="truncate">{{ t('home.footnote') }}</span>
      <span aria-hidden="true">·</span>
      <button
        type="button"
        class="shrink-0 underline-offset-4 transition hover:text-ink hover:underline"
        @click="emit('rules')"
      >
        {{ t('action.rules') }}
      </button>
    </footer>
  </div>
</template>
