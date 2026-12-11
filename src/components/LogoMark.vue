<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(defineProps<{ size?: number }>(), { size: 28 })

// All four stones share one diameter. The white ones use an *inset* border so
// they are not visually larger than the black ones (a ring would add 2px).
const dot = computed(() => Math.max(7, Math.round(props.size * 0.29)))
const gap = computed(() => Math.max(2, Math.round(props.size * 0.07)))
</script>

<template>
  <span
    class="inline-flex shrink-0 items-center justify-center rounded-full bg-white/70 ring-1 ring-white/70"
    :style="{ width: `${size}px`, height: `${size}px` }"
    aria-hidden="true"
  >
    <span
      class="grid"
      :style="{ gridTemplateColumns: `${dot}px ${dot}px`, gap: `${gap}px` }"
    >
      <span
        class="rounded-full bg-ink"
        :style="{ width: `${dot}px`, height: `${dot}px` }"
      />
      <span
        class="box-border rounded-full border border-ink/25 bg-[#f8f3e6]"
        :style="{ width: `${dot}px`, height: `${dot}px` }"
      />
      <span
        class="box-border rounded-full border border-ink/25 bg-[#f8f3e6]"
        :style="{ width: `${dot}px`, height: `${dot}px` }"
      />
      <span
        class="rounded-full bg-ink"
        :style="{ width: `${dot}px`, height: `${dot}px` }"
      />
    </span>
  </span>
</template>
