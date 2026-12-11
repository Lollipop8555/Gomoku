<script setup lang="ts">
import { computed } from 'vue'
import { BLACK } from '../game/types'

const props = withDefaults(
  defineProps<{ player: number; size?: number; glow?: boolean }>(),
  { size: 20, glow: true },
)

const skin = computed(() =>
  props.player === BLACK
    ? { background: 'radial-gradient(circle at 34% 28%, #7b8c96, #2b3a43 62%, #18232a)' }
    : { background: 'radial-gradient(circle at 34% 28%, #ffffff, #f8f3e7 62%, #dcd4c1)' },
)
</script>

<template>
  <span
    class="inline-block shrink-0 rounded-full"
    :class="player === BLACK ? 'ring-1 ring-white/25' : 'ring-1 ring-black/10'"
    :style="{
      width: `${size}px`,
      height: `${size}px`,
      boxShadow: glow ? '0 3px 9px -2px rgba(35, 50, 56, 0.5)' : 'none',
      ...skin,
    }"
  />
</template>
