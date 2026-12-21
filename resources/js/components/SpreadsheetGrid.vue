<script setup lang="ts">
import {computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch} from 'vue'
import {ArrowDown, ArrowUp, ArrowUpDown, Check, X} from '@lucide/vue'
import {cn} from '../lib/utils'
import {
    copyText,
    editorAllowsEmpty,
    moveCell,
    optimisticDisplay,
    parseCellInput,
    parseTsv,
    rangeBetween,
    rangeContains,
    rangeSize,
    toTsv,
    type CellMove,
    type CellPosition,
} from '../lib/spreadsheet'
import {xsrfHeaders} from '../composables/useTableTransport'
import {useTranslations} from '../composables/useTranslations'
import type {CellEditor, Column, InlineEditConfig} from '../types/table-builder'

type RowKey = string | number

export interface SpreadsheetSavedCell {
    row: any
    column: Column
    value: unknown
    display: unknown
}

interface Override {
    value: unknown
    display: unknown
    locked: boolean
}

interface PendingChange {
    row: number
    column: number
    value: unknown
}

interface Editing {
    row: number
    column: number
    draft: string
}

const props = withDefaults(defineProps<{
    rows: any[]
    columns: Column[]
    rowKey: (row: any) => RowKey | null
    inlineEdit?: InlineEditConfig | null
    stickyFirstColumn?: boolean
    loading?: boolean
    pending?: boolean
    sortOf?: (column: Column) => 'asc' | 'desc' | false | null | undefined
}>(), {
    inlineEdit: null,
    stickyFirstColumn: false,
    loading: false,
    pending: false,
    sortOf: undefined,
})

const emit = defineEmits<{
    saved: [SpreadsheetSavedCell[]]
    sort: [Column]
}>()

const {t} = useTranslations('vue_table_builder_table_translations')

const DEFAULT_BATCH_LIMIT = 500

const root = ref<HTMLElement | null>(null)
const active = ref<CellPosition>({row: 0, column: 0})
const extent = ref<CellPosition>({row: 0, column: 0})
const editing = ref<Editing | null>(null)
const dragging = ref(false)
const status = ref('')
const overrides = reactive(new Map<string, Override>())
const errors = reactive(new Map<string, string>())
const pendingCells = reactive(new Set<string>())

const size = computed(() => ({rows: props.rows.length, columns: props.columns.length}))
const range = computed(() => rangeBetween(active.value, extent.value))
const hasRange = computed(() => rangeSize(range.value) > 1)

function cellKey(rowIndex: number, columnIndex: number): string {
    const key = props.rowKey(props.rows[rowIndex])

    return `${key ?? `#${rowIndex}`}\u0000${props.columns[columnIndex]?.key}`
}

function readValue(row: any, key: string): unknown {
    return key.split('.').reduce((object, segment) => object?.[segment], row)
}

function editorAt(rowIndex: number, columnIndex: number): CellEditor | null {
    const row = props.rows[rowIndex]
    const column = props.columns[columnIndex]
    const editable = row?.__editable

    if (!props.inlineEdit?.batchUrl || !column?.editable || props.rowKey(row) === null) {
        return null
    }

    if (editable === null || typeof editable !== 'object' || !(column.key in editable)) {
        return null
    }

    if (overrides.get(cellKey(rowIndex, columnIndex))?.locked) {
        return null
    }

    return column.editable
}

function rawValue(rowIndex: number, columnIndex: number): unknown {
    const override = overrides.get(cellKey(rowIndex, columnIndex))

    if (override) {
        return override.value
    }

    return props.rows[rowIndex]?.__editable?.[props.columns[columnIndex].key]
}

function displayOf(rowIndex: number, columnIndex: number): unknown {
    const override = overrides.get(cellKey(rowIndex, columnIndex))

    if (override) {
        return override.display
    }

    return readValue(props.rows[rowIndex], props.columns[columnIndex].key)
}

function isTruthy(value: unknown): boolean {
    return value === true || value === 1 || value === '1'
}

function isBooleanEditor(editor: CellEditor | null): boolean {
    return editor?.type === 'checkbox' || editor?.type === 'toggle'
}

function asText(value: unknown): string {
    return value === null || value === undefined ? '' : String(value)
}

watch(() => props.rows, () => {
    overrides.clear()
    editing.value = null

    const lastRow = Math.max(props.rows.length - 1, 0)

    active.value = {row: Math.min(active.value.row, lastRow), column: active.value.column}
    extent.value = {row: Math.min(extent.value.row, lastRow), column: extent.value.column}
})

watch(() => props.columns.length, (count) => {
    const lastColumn = Math.max(count - 1, 0)

    active.value = {row: active.value.row, column: Math.min(active.value.column, lastColumn)}
    extent.value = {row: extent.value.row, column: Math.min(extent.value.column, lastColumn)}
})

function cellElement(position: CellPosition): HTMLElement | null {
    return root.value?.querySelector<HTMLElement>(`[data-cell="${position.row}:${position.column}"]`) ?? null
}

async function focusActive(): Promise<void> {
    await nextTick()

    const element = cellElement(active.value)

    element?.focus({preventScroll: true})

    if (typeof element?.scrollIntoView === 'function') {
        element.scrollIntoView({block: 'nearest', inline: 'nearest'})
    }
}

function select(position: CellPosition, extend = false): void {
    if (extend) {
        extent.value = position
    } else {
        active.value = position
        extent.value = position
    }

    void focusActive()
}

function navigate(move: CellMove, extend = false): void {
    const next = moveCell(extend ? extent.value : active.value, move, size.value)

    if (next) {
        select(next, extend)
    }
}

const activeError = computed(() => errors.get(cellKey(active.value.row, active.value.column)) ?? null)
const message = computed(() => activeError.value ?? status.value)

async function startEditing(initial?: string): Promise<void> {
    const {row, column} = active.value
    const editor = editorAt(row, column)

    if (!editor || isBooleanEditor(editor) || pendingCells.has(cellKey(row, column))) {
        return
    }

    extent.value = active.value
    editing.value = {row, column, draft: initial ?? asText(rawValue(row, column))}

    await nextTick()

    const field = root.value?.querySelector<HTMLInputElement | HTMLSelectElement>('[data-spreadsheet-editor]')

    field?.focus()

    if (field instanceof HTMLInputElement && initial === undefined) {
        field.select()
    }
}

function isSameValue(editor: CellEditor, next: unknown, current: unknown): boolean {
    if (editor.type === 'number' && next !== null && asText(current) !== '') {
        return Number(next) === Number(current)
    }

    return asText(next) === asText(current)
}

function commitEditing(move?: CellMove): void {
    const current = editing.value

    if (!current) {
        return
    }

    editing.value = null

    const editor = editorAt(current.row, current.column)

    if (editor) {
        const parsed = parseCellInput(editor, current.draft)

        if (!isSameValue(editor, parsed.value, rawValue(current.row, current.column))) {
            void save([{row: current.row, column: current.column, value: parsed.value}])
        }
    }

    if (move) {
        navigate(move)

        return
    }

    void focusActive()
}

function cancelEditing(): void {
    editing.value = null

    void focusActive()
}

function onEditorKeydown(event: KeyboardEvent): void {
    event.stopPropagation()

    if (event.key === 'Escape') {
        event.preventDefault()
        cancelEditing()

        return
    }

    if (event.key === 'Enter') {
        event.preventDefault()
        commitEditing(event.shiftKey ? 'up' : 'down')

        return
    }

    if (event.key === 'Tab') {
        event.preventDefault()
        commitEditing(event.shiftKey ? 'previous' : 'next')
    }
}

function toggleCell(rowIndex: number, columnIndex: number): void {
    const editor = editorAt(rowIndex, columnIndex)

    if (!isBooleanEditor(editor) || pendingCells.has(cellKey(rowIndex, columnIndex))) {
        return
    }

    void save([{row: rowIndex, column: columnIndex, value: !isTruthy(rawValue(rowIndex, columnIndex))}])
}

function cellsInRange(): CellPosition[] {
    const cells: CellPosition[] = []

    for (let row = range.value.top; row <= range.value.bottom; row++) {
        for (let column = range.value.left; column <= range.value.right; column++) {
            cells.push({row, column})
        }
    }

    return cells
}

function clearRange(): void {
    const changes: PendingChange[] = []
    let skipped = 0

    cellsInRange().forEach(({row, column}) => {
        const editor = editorAt(row, column)

        if (!editor || !editorAllowsEmpty(editor)) {
            skipped++

            return
        }

        if (asText(rawValue(row, column)) !== '') {
            changes.push({row, column, value: null})
        }
    })

    if (changes.length > 0) {
        void save(changes, skipped)

        return
    }

    status.value = skipped > 0 ? t('vue-table-builder::table.spreadsheet.skipped', {count: skipped}) : ''
}

function selectAll(): void {
    active.value = {row: 0, column: 0}
    extent.value = {row: Math.max(size.value.rows - 1, 0), column: Math.max(size.value.columns - 1, 0)}

    void focusActive()
}

const MOVES: Record<string, CellMove> = {
    ArrowUp: 'up',
    ArrowDown: 'down',
    ArrowLeft: 'left',
    ArrowRight: 'right',
}

function onKeydown(event: KeyboardEvent): void {
    if (editing.value || size.value.rows === 0) {
        return
    }

    const modifier = event.ctrlKey || event.metaKey
    const {row, column} = active.value
    const editor = editorAt(row, column)

    if (event.key in MOVES) {
        event.preventDefault()
        navigate(modifier ? edgeMove(MOVES[event.key]) : MOVES[event.key], event.shiftKey)

        return
    }

    if (event.key === 'Home' || event.key === 'End') {
        event.preventDefault()

        const start = event.key === 'Home'

        navigate(modifier ? (start ? 'grid-start' : 'grid-end') : (start ? 'row-start' : 'row-end'), event.shiftKey)

        return
    }

    if (event.key === 'Tab') {
        const next = moveCell(active.value, event.shiftKey ? 'previous' : 'next', size.value)

        if (next) {
            event.preventDefault()
            select(next)
        }

        return
    }

    if (event.key === 'Enter') {
        event.preventDefault()

        if (!event.shiftKey && editor && !isBooleanEditor(editor)) {
            void startEditing()

            return
        }

        navigate(event.shiftKey ? 'up' : 'down')

        return
    }

    if (event.key === 'F2') {
        event.preventDefault()
        void startEditing()

        return
    }

    if (event.key === 'Escape') {
        extent.value = active.value
        status.value = ''

        return
    }

    if (event.key === 'Delete' || event.key === 'Backspace') {
        event.preventDefault()
        clearRange()

        return
    }

    if (event.key === ' ' && isBooleanEditor(editor)) {
        event.preventDefault()
        toggleCell(row, column)

        return
    }

    if (modifier && event.key.toLowerCase() === 'a') {
        event.preventDefault()
        selectAll()

        return
    }

    if (event.key.length === 1 && !modifier && !event.altKey && (editor?.type === 'text' || editor?.type === 'number')) {
        event.preventDefault()
        void startEditing(event.key)
    }
}

const EDGE_MOVES: Partial<Record<CellMove, CellMove>> = {
    up: 'column-start',
    down: 'column-end',
    left: 'row-start',
    right: 'row-end',
}

function edgeMove(move: CellMove): CellMove {
    return EDGE_MOVES[move] ?? move
}

function ownsFocus(): boolean {
    return Boolean(root.value && typeof document !== 'undefined' && root.value.contains(document.activeElement)) && !editing.value
}

function copySelection(event: ClipboardEvent): void {
    if (!ownsFocus() || size.value.rows === 0) {
        return
    }

    const rows: string[][] = []

    for (let row = range.value.top; row <= range.value.bottom; row++) {
        const cells: string[] = []

        for (let column = range.value.left; column <= range.value.right; column++) {
            const definition = props.columns[column]
            const editor = definition.editable && props.rows[row]?.__editable && definition.key in props.rows[row].__editable
                ? definition.editable
                : null

            cells.push(copyText(editor, rawValue(row, column), displayOf(row, column), definition.boolean))
        }

        rows.push(cells)
    }

    event.clipboardData?.setData('text/plain', toTsv(rows))
    event.preventDefault()

    status.value = t('vue-table-builder::table.spreadsheet.copied', {count: rangeSize(range.value)})
}

function pasteText(text: string): void {
    const data = parseTsv(text)

    if (data.length === 0 || size.value.rows === 0) {
        return
    }

    const fillsRange = data.length === 1 && data[0].length === 1 && hasRange.value
    const top = range.value.top
    const left = range.value.left
    const height = fillsRange ? range.value.bottom - top + 1 : data.length
    const width = fillsRange ? range.value.right - left + 1 : Math.max(...data.map((row) => row.length))
    const changes: PendingChange[] = []
    let skipped = 0
    let bottom = top
    let right = left

    for (let rowOffset = 0; rowOffset < height; rowOffset++) {
        for (let columnOffset = 0; columnOffset < width; columnOffset++) {
            const row = top + rowOffset
            const column = left + columnOffset
            const cell = fillsRange ? data[0][0] : data[rowOffset]?.[columnOffset]

            if (row >= size.value.rows || column >= size.value.columns || cell === undefined) {
                continue
            }

            bottom = Math.max(bottom, row)
            right = Math.max(right, column)

            const editor = editorAt(row, column)

            if (!editor) {
                skipped++

                continue
            }

            changes.push({row, column, value: parseCellInput(editor, cell).value})
        }
    }

    active.value = {row: top, column: left}
    extent.value = {row: bottom, column: right}

    if (changes.length > 0) {
        void save(changes, skipped)

        return
    }

    status.value = t('vue-table-builder::table.spreadsheet.skipped', {count: skipped})
}

function pasteClipboard(event: ClipboardEvent): void {
    if (!ownsFocus()) {
        return
    }

    const text = event.clipboardData?.getData('text/plain') ?? ''

    event.preventDefault()
    pasteText(text)
}

async function failureMessages(response: Response, count: number): Promise<Map<number, string>> {
    const messages = new Map<number, string>()

    if (response.status === 422) {
        const body = await response.json().catch(() => null)

        Object.entries<string[]>(body?.errors ?? {}).forEach(([key, list]) => {
            const match = /^changes\.(\d+)\./.exec(key)

            if (match && Array.isArray(list) && list.length > 0) {
                messages.set(Number(match[1]), list[0])
            }
        })

        if (messages.size > 0) {
            return messages
        }
    }

    const fallback = response.status === 403
        ? t('vue-table-builder::table.inline_edit.forbidden')
        : response.status === 404
            ? t('vue-table-builder::table.inline_edit.not_found')
            : t('vue-table-builder::table.inline_edit.error')

    for (let index = 0; index < count; index++) {
        messages.set(index, fallback)
    }

    return messages
}

function skippedSuffix(skipped: number): string {
    return skipped > 0 ? ` ${t('vue-table-builder::table.spreadsheet.skipped', {count: skipped})}` : ''
}

async function save(changes: PendingChange[], skipped = 0): Promise<void> {
    const url = props.inlineEdit?.batchUrl
    const limit = props.inlineEdit?.batchLimit ?? DEFAULT_BATCH_LIMIT

    if (!url) {
        return
    }

    if (changes.length > limit) {
        status.value = t('vue-table-builder::table.spreadsheet.too_many', {limit})

        return
    }

    const entries = changes.map((change) => ({
        ...change,
        key: cellKey(change.row, change.column),
        record: props.rows[change.row],
        definition: props.columns[change.column],
        editor: props.columns[change.column].editable as CellEditor,
    }))
    const previous = new Map(entries.map((entry) => [entry.key, overrides.get(entry.key)]))

    entries.forEach((entry) => {
        overrides.set(entry.key, {value: entry.value, display: optimisticDisplay(entry.editor, entry.value), locked: false})
        errors.delete(entry.key)
        pendingCells.add(entry.key)
    })

    const rollback = (): void => {
        entries.forEach((entry) => {
            const before = previous.get(entry.key)

            if (before) {
                overrides.set(entry.key, before)

                return
            }

            overrides.delete(entry.key)
        })
    }

    try {
        const response = await fetch(url, {
            method: 'POST',
            credentials: 'same-origin',
            headers: {'Content-Type': 'application/json', Accept: 'application/json', ...xsrfHeaders()},
            body: JSON.stringify({
                changes: entries.map((entry) => ({id: props.rowKey(entry.record), column: entry.definition.key, value: entry.value})),
            }),
        })

        if (!response.ok) {
            rollback()

            const messages = await failureMessages(response, entries.length)

            messages.forEach((text, index) => {
                if (entries[index]) {
                    errors.set(entries[index].key, text)
                }
            })

            status.value = t('vue-table-builder::table.spreadsheet.failed') + skippedSuffix(skipped)

            return
        }

        const body = await response.json().catch(() => ({}))
        const cells: any[] = Array.isArray(body?.cells) ? body.cells : []

        entries.forEach((entry, index) => {
            const cell = cells[index]

            if (!cell) {
                return
            }

            overrides.set(entry.key, {value: cell.value, display: cell.display, locked: cell.editable === false})
        })

        status.value = t('vue-table-builder::table.spreadsheet.saved', {count: entries.length}) + skippedSuffix(skipped)

        emit('saved', entries.map((entry) => ({
            row: entry.record,
            column: entry.definition,
            value: overrides.get(entry.key)?.value,
            display: overrides.get(entry.key)?.display,
        })))
    } catch {
        rollback()

        entries.forEach((entry) => errors.set(entry.key, t('vue-table-builder::table.inline_edit.error')))

        status.value = t('vue-table-builder::table.spreadsheet.failed') + skippedSuffix(skipped)
    } finally {
        entries.forEach((entry) => pendingCells.delete(entry.key))
    }
}

function onCellMousedown(event: MouseEvent, rowIndex: number, columnIndex: number): void {
    if (event.button !== 0) {
        return
    }

    if (editing.value && (editing.value.row !== rowIndex || editing.value.column !== columnIndex)) {
        commitEditing()
    }

    if (editing.value) {
        return
    }

    if (event.shiftKey) {
        event.preventDefault()
        select({row: rowIndex, column: columnIndex}, true)

        return
    }

    dragging.value = true
    select({row: rowIndex, column: columnIndex})
}

function onCellMouseenter(rowIndex: number, columnIndex: number): void {
    if (!dragging.value) {
        return
    }

    extent.value = {row: rowIndex, column: columnIndex}
}

function stopDragging(): void {
    dragging.value = false
}

function onBooleanClick(rowIndex: number, columnIndex: number): void {
    select({row: rowIndex, column: columnIndex})
    toggleCell(rowIndex, columnIndex)
}

onMounted(() => {
    document.addEventListener('copy', copySelection)
    document.addEventListener('paste', pasteClipboard)
    window.addEventListener('mouseup', stopDragging)
})

onBeforeUnmount(() => {
    document.removeEventListener('copy', copySelection)
    document.removeEventListener('paste', pasteClipboard)
    window.removeEventListener('mouseup', stopDragging)
})

defineExpose({pasteText})

function isActive(rowIndex: number, columnIndex: number): boolean {
    return active.value.row === rowIndex && active.value.column === columnIndex
}

function isEditing(rowIndex: number, columnIndex: number): boolean {
    return editing.value?.row === rowIndex && editing.value?.column === columnIndex
}

function isSticky(columnIndex: number): boolean {
    return props.stickyFirstColumn && columnIndex === 0
}

function headerClass(columnIndex: number): string {
    return cn(
        'sticky top-0 z-[3] border-r border-b bg-muted px-2 py-2 text-left font-medium whitespace-nowrap text-muted-foreground',
        isSticky(columnIndex) ? 'left-0 z-[4]' : '',
        props.columns[columnIndex]?.head_class,
    )
}

const ALIGNMENT_CLASSES: Record<string, string> = {
    center: 'text-center',
    right: 'text-right tabular-nums',
}

function cellClass(rowIndex: number, columnIndex: number): string {
    const key = cellKey(rowIndex, columnIndex)
    const editor = editorAt(rowIndex, columnIndex)
    const selected = hasRange.value && rangeContains(range.value, rowIndex, columnIndex)

    return cn(
        'relative h-9 max-w-80 cursor-cell truncate border-r border-b bg-card px-2 py-1 align-middle outline-none select-none',
        props.columns[columnIndex]?.class,
        isSticky(columnIndex) ? 'sticky left-0 z-[2]' : '',
        editor ? '' : 'bg-muted text-muted-foreground',
        ALIGNMENT_CLASSES[props.columns[columnIndex]?.alignment] ?? '',
        editor?.type === 'number' ? 'text-right tabular-nums' : '',
        selected ? 'bg-accent text-accent-foreground' : '',
        errors.has(key) ? 'bg-destructive/10 ring-1 ring-destructive ring-inset' : '',
        pendingCells.has(key) ? 'opacity-60' : '',
        isActive(rowIndex, columnIndex) ? 'z-[1] ring-2 ring-primary ring-inset' : '',
    )
}

function ariaSort(column: Column): 'ascending' | 'descending' | 'none' | undefined {
    if (!column.sortable) {
        return undefined
    }

    const sorted = props.sortOf?.(column)

    if (sorted === 'asc') {
        return 'ascending'
    }

    return sorted === 'desc' ? 'descending' : 'none'
}

const EDITOR_CLASS = 'absolute inset-0 h-full w-full rounded-none border-0 bg-background px-2 text-sm text-foreground outline-none ring-2 ring-primary ring-inset'
</script>

<template>
    <div
        ref="root"
        class="rounded-md border bg-card text-card-foreground"
        :class="loading ? 'opacity-60 transition-opacity' : ''"
        :aria-busy="loading"
        data-table-spreadsheet
    >
        <div v-if="pending && rows.length === 0" class="space-y-2 p-4" aria-busy="true" data-testid="table-loading">
            <div class="h-8 w-2/3 animate-pulse rounded-md bg-muted"/>
            <div class="h-40 animate-pulse rounded-md bg-muted"/>
        </div>
        <div v-else-if="rows.length === 0" class="p-6 text-center text-muted-foreground" data-testid="table-empty" data-empty-state>
            <slot name="empty"/>
        </div>
        <div v-else class="max-h-[70vh] overflow-auto rounded-md">
            <table
                role="grid"
                aria-multiselectable="true"
                :aria-label="t('vue-table-builder::table.spreadsheet.label')"
                :aria-rowcount="rows.length + 1"
                :aria-colcount="columns.length"
                class="w-full border-separate border-spacing-0 text-sm"
                @keydown="onKeydown"
            >
                <thead>
                    <tr role="row" aria-rowindex="1">
                        <th
                            v-for="(column, columnIndex) in columns"
                            :key="column.key"
                            role="columnheader"
                            scope="col"
                            :aria-colindex="columnIndex + 1"
                            :aria-sort="ariaSort(column)"
                            :class="headerClass(columnIndex)"
                            :data-column-key="column.key"
                        >
                            <button
                                v-if="column.sortable"
                                type="button"
                                tabindex="-1"
                                class="flex cursor-pointer items-center gap-1.5 hover:text-foreground"
                                :class="sortOf?.(column) ? 'font-semibold text-foreground' : ''"
                                @click="emit('sort', column)"
                            >
                                {{ column.label }}
                                <ArrowUp v-if="sortOf?.(column) === 'asc'" class="h-4 w-4" aria-hidden="true"/>
                                <ArrowDown v-else-if="sortOf?.(column) === 'desc'" class="h-4 w-4" aria-hidden="true"/>
                                <ArrowUpDown v-else class="h-4 w-4 opacity-40" aria-hidden="true"/>
                            </button>
                            <span v-else>{{ column.label }}</span>
                        </th>
                    </tr>
                </thead>
                <tbody>
                    <tr
                        v-for="(row, rowIndex) in rows"
                        :key="rowKey(row) ?? `row-index-${rowIndex}`"
                        role="row"
                        :aria-rowindex="rowIndex + 2"
                        data-testid="table-row"
                    >
                        <td
                            v-for="(column, columnIndex) in columns"
                            :key="column.key"
                            role="gridcell"
                            :tabindex="isActive(rowIndex, columnIndex) ? 0 : -1"
                            :aria-colindex="columnIndex + 1"
                            :aria-selected="isActive(rowIndex, columnIndex) || (hasRange && rangeContains(range, rowIndex, columnIndex)) ? 'true' : 'false'"
                            :aria-readonly="editorAt(rowIndex, columnIndex) ? undefined : 'true'"
                            :aria-invalid="errors.has(cellKey(rowIndex, columnIndex)) ? 'true' : undefined"
                            :aria-busy="pendingCells.has(cellKey(rowIndex, columnIndex)) ? 'true' : undefined"
                            :title="errors.get(cellKey(rowIndex, columnIndex))"
                            :class="cellClass(rowIndex, columnIndex)"
                            :data-cell="`${rowIndex}:${columnIndex}`"
                            :data-column-key="column.key"
                            :data-cell-error="errors.has(cellKey(rowIndex, columnIndex)) ? '' : undefined"
                            @mousedown="onCellMousedown($event, rowIndex, columnIndex)"
                            @mouseenter="onCellMouseenter(rowIndex, columnIndex)"
                            @dblclick="startEditing()"
                        >
                            <template v-if="isEditing(rowIndex, columnIndex) && editing">
                                <select
                                    v-if="column.editable?.type === 'select'"
                                    v-model="editing.draft"
                                    :class="EDITOR_CLASS"
                                    :aria-label="t('vue-table-builder::table.inline_edit.edit', {column: column.label})"
                                    data-spreadsheet-editor
                                    @keydown="onEditorKeydown"
                                    @change="commitEditing()"
                                    @blur="commitEditing()"
                                >
                                    <option value="">{{ column.editable?.placeholder ?? '' }}</option>
                                    <option v-for="option in column.editable?.options" :key="option.value" :value="option.value">{{ option.label }}</option>
                                </select>
                                <input
                                    v-else
                                    v-model="editing.draft"
                                    type="text"
                                    :inputmode="column.editable?.type === 'number' ? ((column.editable?.decimals ?? 0) > 0 ? 'decimal' : 'numeric') : undefined"
                                    :placeholder="column.editable?.placeholder ?? undefined"
                                    :class="cn(EDITOR_CLASS, column.editable?.type === 'number' ? 'text-right tabular-nums' : '')"
                                    :aria-label="t('vue-table-builder::table.inline_edit.edit', {column: column.label})"
                                    data-spreadsheet-editor
                                    @keydown="onEditorKeydown"
                                    @blur="commitEditing()"
                                >
                            </template>
                            <button
                                v-else-if="isBooleanEditor(editorAt(rowIndex, columnIndex))"
                                type="button"
                                tabindex="-1"
                                role="checkbox"
                                :aria-checked="isTruthy(rawValue(rowIndex, columnIndex)) ? 'true' : 'false'"
                                :aria-label="t('vue-table-builder::table.inline_edit.edit', {column: column.label})"
                                :class="column.editable?.type === 'toggle'
                                    ? cn('inline-flex h-5 w-9 items-center rounded-full border-2 border-transparent transition-colors', isTruthy(rawValue(rowIndex, columnIndex)) ? 'bg-primary' : 'bg-input')
                                    : cn('inline-flex size-4 items-center justify-center rounded-[4px] border shadow-xs', isTruthy(rawValue(rowIndex, columnIndex)) ? 'border-primary bg-primary text-primary-foreground' : 'border-input bg-background')"
                                data-spreadsheet-boolean
                                @mousedown.stop.prevent
                                @click.stop="onBooleanClick(rowIndex, columnIndex)"
                            >
                                <span
                                    v-if="column.editable?.type === 'toggle'"
                                    class="block size-4 rounded-full bg-background shadow-sm transition-transform"
                                    :class="isTruthy(rawValue(rowIndex, columnIndex)) ? 'translate-x-4' : 'translate-x-0'"
                                />
                                <Check v-else-if="isTruthy(rawValue(rowIndex, columnIndex))" class="size-3.5" aria-hidden="true"/>
                            </button>
                            <template v-else-if="column.boolean">
                                <Check v-if="isTruthy(displayOf(rowIndex, columnIndex))" class="size-4 text-emerald-600" role="img" :aria-label="t('export.yes')"/>
                                <X v-else class="size-4 text-muted-foreground" role="img" :aria-label="t('export.no')"/>
                            </template>
                            <span v-else-if="asText(displayOf(rowIndex, columnIndex)) !== ''" v-html="displayOf(rowIndex, columnIndex)"></span>
                        </td>
                    </tr>
                </tbody>
            </table>
        </div>
        <p
            role="status"
            aria-live="polite"
            :class="message ? 'border-t px-3 py-2 text-xs text-muted-foreground' : 'sr-only'"
            :data-spreadsheet-error="activeError ? '' : undefined"
            data-spreadsheet-status
        >{{ message }}</p>
    </div>
</template>
