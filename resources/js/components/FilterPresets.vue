<script setup lang="ts">
import {cn} from '../lib/utils'
import type {FilterPresetPill} from '../types/table-builder'

defineProps<{
    label: string
    presets: FilterPresetPill[]
    disabled?: boolean
}>()

const emit = defineEmits<{
    apply: [preset: FilterPresetPill]
}>()
</script>

<template>
    <div class="flex flex-wrap items-center gap-2 pt-2" role="group" :aria-label="label" data-filter-presets>
        <button
            v-for="preset in presets"
            :key="preset.id"
            type="button"
            :class="cn(
                'rounded-full border px-3 py-1 text-xs transition-colors outline-none pointer-coarse:py-2 focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50',
                preset.active
                    ? 'border-blue-600 bg-blue-600 text-white dark:border-blue-500 dark:bg-blue-500'
                    : 'border-input text-foreground hover:bg-accent hover:text-accent-foreground',
            )"
            :disabled="disabled"
            :aria-pressed="preset.active ? 'true' : 'false'"
            :data-filter-preset-pill="preset.filterKey"
            :data-active="preset.active ? 'true' : undefined"
            @click="emit('apply', preset)"
        >
            {{ preset.label }}
        </button>
    </div>
</template>
