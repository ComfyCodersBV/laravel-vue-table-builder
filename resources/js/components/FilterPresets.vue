<script setup lang="ts">
import {cn} from '../lib/utils'
import type {FilterOnlySelect, FilterPresetPill} from '../types/table-builder'
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from './ui/select'

withDefaults(defineProps<{
    label: string
    presets: FilterPresetPill[]
    onlySelects?: FilterOnlySelect[]
    disabled?: boolean
}>(), {
    onlySelects: () => [],
})

const emit = defineEmits<{
    apply: [preset: FilterPresetPill]
    only: [filterKey: string, value: string]
}>()

function chooseOnly(filterKey: string, value: unknown): void {
    if (typeof value !== 'string' || value === '') {
        return
    }

    emit('only', filterKey, value)
}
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

        <Select
            v-for="select in onlySelects"
            :key="`${select.filterKey}-${select.value ?? ''}`"
            :model-value="select.value"
            :disabled="disabled"
            @update:model-value="(value: unknown) => chooseOnly(select.filterKey, value)"
        >
            <SelectTrigger
                :class="cn('w-52', select.value && 'border-blue-600 dark:border-blue-500')"
                :aria-label="select.value ? undefined : select.placeholder"
                :data-filter-only-select="select.filterKey"
                :data-active="select.value ? 'true' : undefined"
            >
                <SelectValue :placeholder="select.placeholder"/>
            </SelectTrigger>
            <SelectContent>
                <SelectItem
                    v-for="option in select.options"
                    :key="option.value"
                    :value="option.value"
                    :data-filter-only-option="option.value"
                >
                    {{ option.label }}
                </SelectItem>
            </SelectContent>
        </Select>
    </div>
</template>
