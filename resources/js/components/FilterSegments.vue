<script setup lang="ts" generic="Segment extends FilterSegment">
import {cn} from '../lib/utils'
import type {FilterSegment} from '../types/table-builder'

defineProps<{
    label: string
    name: string
    segments: Segment[]
    disabled?: boolean
}>()

const emit = defineEmits<{
    select: [segment: Segment]
}>()
</script>

<template>
    <div
        class="flex h-9 w-full max-w-full items-center gap-0.5 overflow-x-auto rounded-[8px] bg-slate-100 p-[3px] pointer-coarse:h-10 sm:inline-flex sm:w-auto dark:bg-slate-800"
        role="group"
        :aria-label="label"
        :data-filter-segments="name"
    >
        <button
            v-for="segment in segments"
            :key="segment.id"
            type="button"
            :class="cn(
                'h-full flex-1 whitespace-nowrap rounded-[6px] px-3 text-sm transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 sm:flex-none',
                segment.active
                    ? 'bg-white font-semibold text-foreground shadow-sm dark:bg-slate-950'
                    : 'text-muted-foreground hover:text-foreground',
            )"
            :disabled="disabled"
            :aria-pressed="segment.active ? 'true' : 'false'"
            :data-filter-segment="segment.id"
            :data-active="segment.active ? 'true' : undefined"
            @click="emit('select', segment)"
        >
            {{ segment.label }}
        </button>
    </div>
</template>
