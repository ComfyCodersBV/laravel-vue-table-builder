<script setup lang="ts">
import {Check, ChevronDown} from '@lucide/vue'
import {nextTick, ref, useId} from 'vue'
import {cn} from '../lib/utils'
import type {FilterOption} from '../types/table-builder'

const props = defineProps<{
    filterKey: string
    label: string
    summary: string
    options: FilterOption[]
    selected: string[]
}>()

const emit = defineEmits<{
    toggle: [value: string, checked: boolean]
}>()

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

function moveTo(index: number): void {
    activeIndex.value = Math.min(Math.max(index, 0), props.options.length - 1)

    scrollToActive()
}

const containedKeys = ['Enter', ' ', 'ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Home', 'End']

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
    <div ref="wrapper" @focusout="handleFocusout">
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

        <ul
            v-if="open"
            :id="`${id}-listbox`"
            ref="listbox"
            role="listbox"
            aria-multiselectable="true"
            tabindex="-1"
            class="mt-1 max-h-60 w-full overflow-y-auto rounded-md border border-input bg-popover p-1 text-popover-foreground shadow-md outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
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
                class="flex cursor-default select-none items-center gap-2 rounded-sm px-2 py-1.5 pointer-coarse:py-2.5 text-sm data-[active=true]:bg-accent data-[active=true]:text-accent-foreground"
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
                {{ option.label }}
            </li>
        </ul>
    </div>
</template>
