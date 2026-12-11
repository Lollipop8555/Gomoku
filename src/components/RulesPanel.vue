<script setup lang="ts">
import { X } from 'lucide-vue-next'
import { t } from '../i18n'

const emit = defineEmits<{ close: [] }>()
</script>

<template>
  <div
    class="fade absolute inset-0 z-50 flex items-center justify-center bg-mist/45 p-4 backdrop-blur-[3px]"
    @click.self="emit('close')"
  >
    <section class="island rise w-[min(92vw,29rem)] p-6 sm:p-7">
      <header class="flex items-center justify-between">
        <h2 class="font-display text-xl">{{ t('rules.title') }}</h2>
        <button type="button" class="icon-btn" @click="emit('close')">
          <X :size="18" :stroke-width="1.7" />
        </button>
      </header>

      <ol class="mt-5 space-y-3.5 text-[0.82rem] leading-relaxed text-ink/85">
        <li class="flex gap-3">
          <span class="mt-0.5 font-display text-xs text-rose">01</span>
          <span>{{ t('rules.one') }}</span>
        </li>
        <li class="flex gap-3">
          <span class="mt-0.5 font-display text-xs text-rose">02</span>
          <span>{{ t('rules.two') }}</span>
        </li>
        <li class="flex gap-3">
          <span class="mt-0.5 font-display text-xs text-rose">03</span>
          <span>{{ t('rules.three') }}</span>
        </li>
        <li class="flex gap-3">
          <span class="mt-0.5 font-display text-xs text-rose">04</span>
          <span>{{ t('rules.four') }}</span>
        </li>
      </ol>

      <button
        type="button"
        class="mt-6 w-full rounded-2xl bg-ink py-3 text-sm text-white transition hover:bg-[#22333a]"
        @click="emit('close')"
      >
        {{ t('rules.close') }}
      </button>
    </section>
  </div>
</template>
