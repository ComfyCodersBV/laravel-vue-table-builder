<script setup lang="ts">
import {computed, nextTick, ref, watch} from 'vue'
import {SwitchRoot, SwitchThumb} from 'reka-ui'
import {Checkbox} from './ui/checkbox'
import {Input} from './ui/input'
import {cn} from '../lib/utils'
import {xsrfHeaders} from '../composables/useTableTransport'
import {useTranslations} from '../composables/useTranslations'
import type {CellEditor, Column} from '../types/table-builder'

const props = defineProps<{
    column: Column & {editable: CellEditor}
    rowKey: string | number
    value: unknown
    display: unknown
    url: string
    compact?: boolean
}>()

const emit = defineEmits<{
    saved: [{value: unknown; display: unknown; editable: boolean}]
}>()

const {t} = useTranslations('vue_table_builder_table_translations')

interface Override {
    value: unknown
    display: unknown
}

const override = ref<Override | null>(null)
const editing = ref(false)
const draft = ref<string | number>('')
const saving = ref(false)
const error = ref<string | null>(null)
const locked = ref(false)

const trigger = ref<HTMLButtonElement | null>(null)
const field = ref<HTMLElement | null>(null)

watch(() => props.value, () => {
    override.value = null
    locked.value = false
})

const editor = computed(() => props.column.editable)
const currentValue = computed(() => override.value ? override.value.value : props.value)
const currentDisplay = computed(() => override.value ? override.value.display : props.display)
const label = computed(() => t('vue-table-builder::table.inline_edit.edit', {column: props.column.label}))

const EDITOR_POSITION_CLASS = 'absolute -top-1 -left-1 z-10 h-8 w-[calc(100%+0.5rem)] min-w-24'

const COMPACT_EDITOR_CLASS = '-top-0.5 h-7'

const FIELD_CLASS = `${EDITOR_POSITION_CLASS} rounded-md border border-input bg-background px-2 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50`

function isTruthy(value: unknown): boolean {
    return value === true || value === 1 || value === '1'
}

function asText(value: unknown): string {
    return value === null || value === undefined ? '' : String(value)
}

function escapeHtml(text: string): string {
    return text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;')
}

function optimisticDisplay(value: unknown): string {
    if (value === null || value === undefined) {
        return ''
    }

    if (editor.value.type === 'select') {
        return escapeHtml(editor.value.options.find((option) => option.value === String(value))?.label ?? String(value))
    }

    if (editor.value.type === 'number' && editor.value.decimals > 0) {
        return Number(value).toFixed(editor.value.decimals)
    }

    return escapeHtml(String(value))
}

const numberStep = computed(() => editor.value.step ?? (editor.value.decimals > 0 ? 1 / 10 ** editor.value.decimals : 1))

async function startEditing(): Promise<void> {
    if (saving.value) {
        return
    }

    error.value = null
    draft.value = asText(currentValue.value)
    editing.value = true

    await nextTick()

    const element = field.value instanceof HTMLElement ? field.value : (field.value as {$el?: HTMLElement} | null)?.$el

    element?.focus()

    if (element instanceof HTMLInputElement) {
        element.select()
    }
}

async function stopEditing(): Promise<void> {
    editing.value = false

    await nextTick()

    trigger.value?.focus()
}

function cancel(): void {
    void stopEditing()
}

function draftValue(): unknown {
    if (editor.value.type !== 'number') {
        return draft.value
    }

    const text = String(draft.value ?? '').trim()

    return text === '' ? null : Number(text)
}

function commit(): void {
    if (!editing.value) {
        return
    }

    const value = draftValue()

    void stopEditing()

    if (isSameValue(value, currentValue.value)) {
        return
    }

    void save(value)
}

function isSameValue(next: unknown, current: unknown): boolean {
    if (editor.value.type === 'number' && next !== null && asText(current) !== '') {
        return Number(next) === Number(current)
    }

    return asText(next) === asText(current)
}

function toggleBoolean(checked: boolean | 'indeterminate'): void {
    void save(checked === true)
}

async function failureMessage(response: Response): Promise<string> {
    if (response.status === 403) {
        return t('vue-table-builder::table.inline_edit.forbidden')
    }

    if (response.status === 404) {
        return t('vue-table-builder::table.inline_edit.not_found')
    }

    if (response.status !== 422) {
        return t('vue-table-builder::table.inline_edit.error')
    }

    const body = await response.json().catch(() => null)

    return body?.errors?.value?.[0] ?? body?.message ?? t('vue-table-builder::table.inline_edit.error')
}

async function save(value: unknown): Promise<void> {
    const previous = override.value

    override.value = {value, display: optimisticDisplay(value)}
    saving.value = true
    error.value = null

    try {
        const response = await fetch(props.url, {
            method: 'POST',
            credentials: 'same-origin',
            headers: {'Content-Type': 'application/json', Accept: 'application/json', ...xsrfHeaders()},
            body: JSON.stringify({id: props.rowKey, column: props.column.key, value}),
        })

        if (!response.ok) {
            override.value = previous
            error.value = await failureMessage(response)

            return
        }

        const body = await response.json().catch(() => ({}))

        override.value = {
            value: 'value' in body ? body.value : value,
            display: 'display' in body ? body.display : override.value?.display,
        }
        locked.value = body.editable === false

        emit('saved', {value: override.value.value, display: override.value.display, editable: !locked.value})
    } catch {
        override.value = previous
        error.value = t('vue-table-builder::table.inline_edit.error')
    } finally {
        saving.value = false
    }
}
</script>

<template>
    <div :class="cn('min-w-0', saving ? 'opacity-60' : '')" data-editable-cell :data-editable-type="editor.type" :aria-busy="saving" @click.stop>
        <span v-if="locked" v-html="currentDisplay"></span>

        <Checkbox
            v-else-if="editor.type === 'checkbox'"
            :model-value="isTruthy(currentValue)"
            :disabled="saving"
            :aria-label="label"
            :aria-invalid="error ? true : undefined"
            data-cell-editor
            @update:model-value="toggleBoolean"
        />

        <SwitchRoot
            v-else-if="editor.type === 'toggle'"
            :model-value="isTruthy(currentValue)"
            :disabled="saving"
            :aria-label="label"
            :aria-invalid="error ? true : undefined"
            data-cell-editor
            class="peer inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent bg-input shadow-xs transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:bg-primary"
            @update:model-value="toggleBoolean"
        >
            <SwitchThumb class="pointer-events-none block size-4 rounded-full bg-background shadow-sm ring-0 transition-transform data-[state=checked]:translate-x-4 data-[state=unchecked]:translate-x-0"/>
        </SwitchRoot>

        <div v-else class="relative">
            <button
                ref="trigger"
                type="button"
                :class="cn(
                    '-mx-1 block min-h-6 w-full cursor-text rounded px-1 text-left hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none',
                    editor.type === 'number' ? 'tabular-nums' : '',
                    editing ? 'invisible' : '',
                )"
                :title="label"
                :tabindex="editing ? -1 : undefined"
                :aria-hidden="editing ? true : undefined"
                data-cell-trigger
                @click="startEditing"
            >
                <span class="sr-only">{{ label }}: </span>
                <span v-if="asText(currentDisplay) !== ''" v-html="currentDisplay"></span>
                <span v-else class="text-muted-foreground">{{ editor.placeholder ?? '' }}</span>
            </button>

            <select
                v-if="editing && editor.type === 'select'"
                ref="field"
                v-model="draft"
                :class="cn(FIELD_CLASS, compact ? COMPACT_EDITOR_CLASS : '')"
                :aria-label="label"
                data-cell-editor
                @change="commit"
                @blur="cancel"
                @keydown.esc.prevent="cancel"
            >
                <option v-if="draft === ''" value="" disabled>{{ editor.placeholder ?? '' }}</option>
                <option v-for="option in editor.options" :key="option.value" :value="option.value">{{ option.label }}</option>
            </select>
            <Input
                v-else-if="editing"
                ref="field"
                v-model="draft"
                :type="editor.type === 'number' ? 'number' : 'text'"
                :inputmode="editor.type === 'number' ? (editor.decimals > 0 ? 'decimal' : 'numeric') : undefined"
                :step="editor.type === 'number' ? numberStep : undefined"
                :min="editor.type === 'number' ? (editor.min ?? undefined) : undefined"
                :max="editor.type === 'number' ? (editor.max ?? undefined) : undefined"
                :placeholder="editor.placeholder ?? undefined"
                :aria-label="label"
                :aria-invalid="error ? true : undefined"
                :class="cn(EDITOR_POSITION_CLASS, 'px-2', compact ? COMPACT_EDITOR_CLASS : '')"
                data-cell-editor
                @keydown.enter.prevent="commit"
                @keydown.esc.prevent="cancel"
                @blur="commit"
            />
        </div>

        <p v-if="error" class="mt-1 text-xs font-normal text-destructive" role="alert" data-cell-error>{{ error }}</p>
    </div>
</template>
