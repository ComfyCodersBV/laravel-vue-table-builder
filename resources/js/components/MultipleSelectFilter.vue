<script setup lang="ts">
import {Check, ChevronDown} from '@lucide/vue'
import {nextTick, ref, useId} from 'vue'
import {useTranslations} from '../composables/useTranslations'
import {cn} from '../lib/utils'
import type {FilterOption} from '../types/table-builder'

const props = defineProps<{
    filterKey: string
    label: string
    summary: string
    options: FilterOption[]
    selected: string[]
    floating?: boolean
}>()

const emit = defineEmits<{
    toggle: [value: string, checked: boolean]
    only: [value: string]
    clear: []
}>()

const {t} = useTranslations('vue_table_builder_table_translations')

const id = useId()
const open = ref(false)
const activeIndex = ref(0)
const wrapper = ref<HTMLElement | null>(null)
const trigger = ref<HTMLButtonElement | null>(null)
const listbox = ref<HTMLElement | null>(null)

function optionId(index: number): string {
    return `${id}-option-${index}`
}

function isSelected(option: FilterOption): boolean {
    return props.selected.includes(option.value)
}

async function openList(): Promise<void> {
    const firstSelected = props.options.findIndex((option) => isSelected(option))

    activeIndex.value = Math.max(firstSelected, 0)
    open.value = true

    await nextTick()

    listbox.value?.focus()
    scrollToActive()
}

function scrollToActive(): void {
    document.getElementById(optionId(activeIndex.value))?.scrollIntoView?.({block: 'nearest'})
}

function closeList(focusTrigger: boolean): void {
    open.value = false

    if (focusTrigger) {
        trigger.value?.focus()
    }
}

function toggleList(): void {
    if (open.value) {
        return closeList(true)
    }

    void openList()
}

function toggleOption(index: number): void {
    const option = props.options[index]

    if (!option) {
        return
    }

    activeIndex.value = index

    emit('toggle', option.value, !isSelected(option))
}

function selectOnly(index: number): void {
    const option = props.options[index]

    if (!option) {
        return
    }

    activeIndex.value = index

    emit('only', option.value)
}

function moveTo(index: number): void {
    activeIndex.value = Math.min(Math.max(index, 0), props.options.length - 1)

    scrollToActive()
}

const containedKeys = ['Enter', ' ', 'ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'Delete', 'Backspace']

function keepsKeyInside(event: KeyboardEvent): boolean {
    if (containedKeys.includes(event.key)) {
        return true
    }

    if (['Escape', 'Tab'].includes(event.key)) {
        return open.value
    }

    return event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey
}

function handleTriggerKeydown(event: KeyboardEvent): void {
    if (!keepsKeyInside(event)) {
        return
    }

    event.stopPropagation()

    if (event.key === 'Tab') {
        return closeList(false)
    }

    if (event.key === 'Escape') {
        event.preventDefault()

        return closeList(true)
    }

    if (!['Enter', ' ', 'ArrowDown'].includes(event.key)) {
        return
    }

    event.preventDefault()

    void openList()
}

const listKeys: Record<string, () => void> = {
    ArrowDown: () => moveTo(activeIndex.value + 1),
    ArrowUp: () => moveTo(activeIndex.value - 1),
    Home: () => moveTo(0),
    End: () => moveTo(props.options.length - 1),
    ' ': () => toggleOption(activeIndex.value),
    Enter: () => toggleOption(activeIndex.value),
    Escape: () => closeList(true),
    o: () => selectOnly(activeIndex.value),
    Delete: () => emit('clear'),
    Backspace: () => emit('clear'),
}

function handleListKeydown(event: KeyboardEvent): void {
    if (!keepsKeyInside(event)) {
        return
    }

    event.stopPropagation()

    if (event.key === 'Tab') {
        return closeList(false)
    }

    const handler = listKeys[event.key]

    if (!handler) {
        return
    }

    event.preventDefault()

    handler()
}

function handleFocusout(event: FocusEvent): void {
    const next = event.relatedTarget as Node | null

    if (next && wrapper.value?.contains(next)) {
        return
    }

    closeList(false)
}
</script>

<template>
    <div ref="wrapper" :class="floating ? 'relative' : undefined" @focusout="handleFocusout">
        <button
            ref="trigger"
            type="button"
            class="flex w-full items-center justify-between gap-2 rounded-md border border-input bg-transparent px-3 py-2 text-left shadow-xs outline-none pointer-coarse:h-10 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 dark:bg-background"
            aria-haspopup="listbox"
            :aria-expanded="open ? 'true' : 'false'"
            :aria-controls="open ? `${id}-listbox` : undefined"
            :aria-label="`${label}: ${summary}`"
            :data-testid="`table-filter-${filterKey}`"
            :data-filter-multiple="filterKey"
            :data-selected-count="selected.length"
            @mousedown.prevent
            @click="toggleList"
            @keydown="handleTriggerKeydown"
        >
            <span class="truncate">{{ summary }}</span>
            <ChevronDown class="h-4 w-4 shrink-0 opacity-50" aria-hidden="true"/>
        </button>

        <div
            v-if="open"
            :class="cn('mt-1 w-full rounded-md border border-input bg-popover text-popover-foreground shadow-md', floating && 'absolute left-0 z-50 min-w-48')"
        >
            <ul
                :id="`${id}-listbox`"
                ref="listbox"
                role="listbox"
                aria-multiselectable="true"
                tabindex="-1"
                class="max-h-60 w-full overflow-y-auto rounded-md p-1 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                :aria-label="label"
                :aria-activedescendant="options.length ? optionId(activeIndex) : undefined"
                :data-filter-options="filterKey"
                @keydown="handleListKeydown"
            >
                <li
                    v-for="(option, index) in options"
                    :id="optionId(index)"
                    :key="option.value"
                    role="option"
                    :aria-selected="isSelected(option) ? 'true' : 'false'"
                    :data-filter-option="option.value"
                    :data-active="index === activeIndex ? 'true' : undefined"
                    class="group flex cursor-default select-none items-center gap-2 rounded-sm px-2 py-1.5 pointer-coarse:py-2.5 text-sm data-[active=true]:bg-accent data-[active=true]:text-accent-foreground"
                    @mousedown.prevent
                    @mousemove="activeIndex = index"
                    @click="toggleOption(index)"
                >
                    <span
                        :class="cn('flex size-4 shrink-0 items-center justify-center rounded-[4px] border border-input shadow-xs', isSelected(option) && 'border-primary bg-primary text-primary-foreground')"
                        aria-hidden="true"
                    >
                        <Check v-if="isSelected(option)" class="size-3.5"/>
                    </span>
                    <span class="flex-1 truncate" data-filter-option-label>{{ option.label }}</span>
                    <button
                        type="button"
                        tabindex="-1"
                        aria-hidden="true"
                        class="shrink-0 rounded-sm px-1 text-xs text-muted-foreground opacity-0 hover:text-foreground hover:underline group-hover:opacity-100 group-data-[active=true]:opacity-100 pointer-coarse:opacity-100"
                        :aria-label="t('vue-table-builder::table.filters.only_option', {label: option.label})"
                        :data-filter-only="option.value"
                        @mousedown.prevent
                        @click.stop="selectOnly(index)"
                    >
                        {{ t('vue-table-builder::table.filters.only') }}
                    </button>
                </li>
            </ul>
            <div class="flex justify-end border-t border-input p-1">
                <button
                    type="button"
                    tabindex="-1"
                    class="rounded-sm px-2 py-1 text-xs text-muted-foreground hover:bg-accent hover:text-accent-foreground disabled:pointer-events-none disabled:opacity-50"
                    :disabled="selected.length === 0"
                    :data-filter-clear="filterKey"
                    @mousedown.prevent
                    @click="emit('clear')"
                >
                    {{ t('vue-table-builder::table.filters.clear_all') }}
                </button>
            </div>
        </div>
    </div>
</template>
