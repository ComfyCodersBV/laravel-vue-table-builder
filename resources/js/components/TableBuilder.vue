<script setup lang="ts">
import {resolveConfirmHandler} from '../lib/confirm-handler'
import {router} from '@inertiajs/vue3'
import {computed, getCurrentInstance, onBeforeUnmount, ref, useSlots, watch} from 'vue'
import {Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow,} from './ui/table'
import {
    DropdownMenu,
    DropdownMenuCheckboxItem,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from './ui/dropdown-menu';
import {Input} from './ui/input';
import {Checkbox} from './ui/checkbox';
import {Button} from './ui/button';
import {ArrowDown, ArrowUp, ArrowUpDown, Check, ChevronDown, Download, Funnel, GripVertical, LayoutGrid, List, Sheet, X} from '@lucide/vue'
import type {Breakpoint, BulkAction, CellEditor, CellUpdate, Column, ConfirmDetails, DateRangePreset, EmptyState, Filter, FilterOption, FilterPresetPill, FilterSegment, RowAction, SelectFilterPreset, SelectionPreset, TableData, TableLayout} from '../types/table-builder'
import {createReusableTemplate, useDebounceFn, useMediaQuery} from '@vueuse/core'
import {useTranslations} from '../composables/useTranslations'
import {useTablePolling} from '../composables/useTablePolling'
import {cn} from '../lib/utils'
import {isTruthy, readCellValue} from '../lib/cell-values'
import {assertSupportedSchemaVersion} from '../lib/schema-version'
import {draggedRowKeys, TABLE_BUILDER_ROWS_MIME} from '../lib/row-drag'
import {resolveRowActionIcon, type RowActionIcons} from '../lib/row-action-icons'
import {DialogContent, DialogDescription, DialogOverlay, DialogPortal, DialogRoot, DialogTitle} from 'reka-ui'
import {useTableTransport, xsrfHeaders, type TableAdapter, type TableFetcher, type TableHistory, type TableTransport} from '../composables/useTableTransport'
import TablePagination from './TablePagination.vue'
import RowActionButtons from './RowActionButtons.vue'
import SelectAllMenu from './SelectAllMenu.vue'
import MultipleSelectFilter from './MultipleSelectFilter.vue'
import FilterSegments from './FilterSegments.vue'
import EditableCell from './EditableCell.vue'
import SpreadsheetGrid, {type SpreadsheetSavedCell} from './SpreadsheetGrid.vue'
import TableSearch from './TableSearch.vue'

const {t} = useTranslations('vue_table_builder_table_translations')

const [DefineFilterControl, ReuseFilterControl] = createReusableTemplate<{filter: Filter, inline: boolean}>()

const props = withDefaults(defineProps<{
    table: TableData
    name?: string
    only?: string[]
    transport?: TableTransport
    paginationPosition?: 'top' | 'bottom' | 'both'
    source?: string
    fetcher?: TableFetcher
    adapter?: TableAdapter
    reorderable?: boolean
    draggableRows?: boolean
    rowClass?: (row: any, index: number) => string | string[] | Record<string, boolean> | undefined
    emptyState?: EmptyState
    confirm?: (message: string, details?: ConfirmDetails) => boolean | Promise<boolean>
    rowActionIcons?: RowActionIcons
    gridClass?: string
    history?: TableHistory
}>(), {
    transport: 'inertia',
    history: 'replace',
    paginationPosition: 'bottom',
    reorderable: false,
    draggableRows: false,
})

assertSupportedSchemaVersion(props.table.schemaVersion)

type RowKey = string | number

const emit = defineEmits<{
    reorder: [{from: number; to: number; row: any}]
    'row-click': [{row: any; index: number; key: RowKey | null; event: MouseEvent}]
    'row-drag-start': [{keys: RowKey[]; rows: any[]; event: DragEvent}]
    'row-drag-end': [{keys: RowKey[]; event: DragEvent}]
    'cell-updated': [CellUpdate]
}>()

const listensToRowClick = Boolean(getCurrentInstance()?.vnode.props?.onRowClick)

function clickedUnclickableColumn(event: MouseEvent): boolean {
    const columnKey = (event.target as HTMLElement | null)?.closest<HTMLElement>('[data-column-key]')?.dataset.columnKey

    return visibleColumns.value.some((column) => column.key === columnKey && column.clickable === false)
}

const INTERACTIVE_ELEMENTS = 'a, button, input, select, textarea, label, summary, [role="button"], [role="checkbox"], [role="link"], [role="menuitem"]'

function clickedInteractiveElement(event: MouseEvent): boolean {
    const target = event.target as HTMLElement | null
    const interactive = target?.closest?.(INTERACTIVE_ELEMENTS)

    return Boolean(interactive && (event.currentTarget as HTMLElement | null)?.contains(interactive))
}

function clickRow(row: any, index: number, event: MouseEvent): void {
    if (clickedUnclickableColumn(event) || clickedInteractiveElement(event)) {
        return
    }

    const url = rowLinkFor(index)

    if (url && opensInNewTab(event) && table.value.rowLinkType !== 'modal' && !rowLinkSendsRequest.value) {
        window.open(url, '_blank', 'noopener')

        return
    }

    if (url) {
        handleRowClick(index)

        return
    }

    emit('row-click', {row, index, key: rowKeyOf(row), event})
}

function middleClickRow(row: any, index: number, event: MouseEvent): void {
    if (event.button !== 1 || !rowLinkFor(index) || rowLinkSendsRequest.value) {
        return
    }

    clickRow(row, index, event)
}

const tableName = computed(() => props.name || props.table?.name || 'default')

const {
    table,
    query,
    loading,
    pending,
    error: transportError,
    sortFor,
    applySort,
    applySortValue,
    currentSortValue,
    applyFilter,
    applySearch,
    applyPerPage,
    applyPage,
    resetFilters,
    reload,
    refresh,
    stateParams,
    isHttp,
} = useTableTransport({
    table: computed(() => props.table),
    transport: computed(() => props.transport),
    source: computed(() => props.source),
    name: tableName,
    only: props.only,
    fetcher: props.fetcher,
    adapter: props.adapter,
    history: props.history,
})

function exportUrl(): string | null {
    const url = table.value.export?.url

    if (!url) {
        return null
    }

    const state = stateParams().toString()

    return state ? `${url}${url.includes('?') ? '&' : '?'}${state}` : url
}

function prepareExport(event: MouseEvent): void {
    const url = exportUrl()

    if (url) {
        (event.currentTarget as HTMLAnchorElement).href = url
    }
}

const rowKeyName = computed(() => table.value.rowKey || 'id')

const searchAbove = computed(() => table.value.searchPlacement === 'above' && Boolean(table.value.searchInputs?.global))

const isCompact = computed(() => table.value.density === 'compact')

const tableCellClass = computed(() => cn(isCompact.value ? 'px-3 py-1.5' : '', table.value.cellClass))

const tableHeadClass = computed(() => cn(isCompact.value ? 'h-9 px-3' : '', table.value.headClass))

function rawRowValue(row: any, key: string): any {
    if (key === rowKeyName.value && row !== null && typeof row === 'object' && '__key' in row) {
        return row.__key
    }

    return row?.[key]
}

function rowKeyOf(row: any): RowKey | null {
    const key = rawRowValue(row, rowKeyName.value)

    return typeof key === 'string' || typeof key === 'number' ? key : null
}

function rowVnodeKey(row: any, index: number): RowKey {
    return rowKeyOf(row) ?? `row-index-${index}`
}

defineExpose({reload, currentQuery: () => ({...query.value}), exportUrl, setSearch})

const columnSelector = computed(() => table.value.columnToggle !== false && table.value.columns.some((column) => column.can_be_hidden))

const hiddenColumns = ref<Set<string>>(new Set(
    props.table.columns.filter(column => column.hidden).map(column => column.key)
))

const visibleColumns = computed(() =>
    table.value.columns.filter(column => !hiddenColumns.value.has(column.key))
)

const shownAtEveryWidth = ref<Set<string>>(new Set())

function toggleColumn(columnKey: string, visible: boolean) {
    if (visible) {
        hiddenColumns.value.delete(columnKey)
        shownAtEveryWidth.value.add(columnKey)
    } else {
        hiddenColumns.value.add(columnKey)
        shownAtEveryWidth.value.delete(columnKey)
    }
    hiddenColumns.value = new Set(hiddenColumns.value)
    shownAtEveryWidth.value = new Set(shownAtEveryWidth.value)
}

const HIDE_BELOW_CELL: Record<Breakpoint, string> = {
    sm: 'hidden sm:table-cell',
    md: 'hidden md:table-cell',
    lg: 'hidden lg:table-cell',
    xl: 'hidden xl:table-cell',
}

const HIDE_BELOW_TILE_LINE: Record<Breakpoint, string> = {
    sm: 'hidden sm:flex',
    md: 'hidden md:flex',
    lg: 'hidden lg:flex',
    xl: 'hidden xl:flex',
}

function hidesBelow(column: Column): Breakpoint | null {
    const breakpoint = column.hide_below

    if (!breakpoint || !(breakpoint in HIDE_BELOW_CELL) || shownAtEveryWidth.value.has(column.key)) {
        return null
    }

    return breakpoint
}

function cellVisibilityClass(column: Column): string {
    if (column.key === visibleColumns.value[0]?.key) {
        return ''
    }

    const breakpoint = hidesBelow(column)

    return breakpoint ? HIDE_BELOW_CELL[breakpoint] : ''
}

function tileLineClass(column: Column): string {
    const breakpoint = hidesBelow(column)

    return breakpoint ? HIDE_BELOW_TILE_LINE[breakpoint] : 'flex'
}

const slots = useSlots()

function rowActionsFor(index: number): RowAction[] {
    return table.value.rowActions?.[index] ?? []
}

const hasRowActions = computed(() => (table.value.rowActions ?? []).some((actions) => actions.length > 0))
const hasActions = computed(() => Boolean(slots.actions) || hasRowActions.value)

const pendingRowAction = ref<RowAction | null>(null)
const busyRowAction = ref<RowAction | null>(null)
const actionRunning = computed(() => pendingRowAction.value !== null)

function finishRowAction(): void {
    pendingRowAction.value = null
    busyRowAction.value = null
}

const awaitingConfirmation = ref(false)

type PendingConfirmation = {
    message: string
    details?: ConfirmDetails
    resolve: (answer: boolean) => void
}

const pendingConfirmation = ref<PendingConfirmation | null>(null)

const confirmDialogOpen = computed({
    get: () => pendingConfirmation.value !== null,
    set: (open: boolean) => {
        if (!open) {
            answerConfirmation(false)
        }
    },
})

function answerConfirmation(answer: boolean): void {
    const pending = pendingConfirmation.value

    if (!pending) {
        return
    }

    pendingConfirmation.value = null
    pending.resolve(answer)
}

function askInDialog(message: string, details?: ConfirmDetails): Promise<boolean> {
    answerConfirmation(false)

    return new Promise((resolve) => {
        pendingConfirmation.value = {message, details, resolve}
    })
}

onBeforeUnmount(() => answerConfirmation(false))

async function confirmed(message: string | null, details?: ConfirmDetails): Promise<boolean> {
    if (!message) {
        return true
    }

    awaitingConfirmation.value = true

    try {
        const handler = resolveConfirmHandler(props.confirm)

        if (handler) {
            return details ? await handler(message, details) : await handler(message)
        }

        return await askInDialog(message, details)
    } finally {
        awaitingConfirmation.value = false
    }
}

function opensInNewTab(event: MouseEvent): boolean {
    return event.metaKey || event.ctrlKey || event.shiftKey || event.button === 1
}

function downloadName(action: RowAction): string {
    return typeof action.download === 'string' ? action.download : ''
}

function triggerDownload(action: RowAction): void {
    const link = document.createElement('a')

    link.href = action.url
    link.download = downloadName(action)
    link.rel = 'noopener'
    link.style.display = 'none'

    document.body.appendChild(link)
    link.click()
    link.remove()
}

async function runRowAction(action: RowAction, event?: MouseEvent): Promise<void> {
    if (action.disabled || actionRunning.value) {
        event?.preventDefault()

        return
    }

    if (action.newTab) {
        if (event && !action.confirm) {
            return
        }

        event?.preventDefault()
        pendingRowAction.value = action

        try {
            if (await confirmed(action.confirm)) {
                window.open(action.url, '_blank', 'noopener')
            }
        } finally {
            finishRowAction()
        }

        return
    }

    if (action.download) {
        if (event && !action.confirm) {
            return
        }

        event?.preventDefault()
        pendingRowAction.value = action

        try {
            if (await confirmed(action.confirm)) {
                triggerDownload(action)
            }
        } finally {
            finishRowAction()
        }

        return
    }

    if (action.method === 'get' && event && opensInNewTab(event)) {
        return
    }

    event?.preventDefault()
    pendingRowAction.value = action

    let accepted = false

    try {
        accepted = await confirmed(action.confirm)
    } finally {
        if (!accepted) {
            finishRowAction()
        }
    }

    if (!accepted) {
        return
    }

    actionError.value = null

    if (action.method === 'get') {
        finishRowAction()

        if (action.visit) {
            router.visit(action.url, {...action.visit})

            return
        }

        router.visit(action.url)

        return
    }

    busyRowAction.value = action

    if (props.transport === 'http') {
        fetch(action.url, {
            method: action.method.toUpperCase(),
            credentials: 'same-origin',
            headers: {Accept: 'application/json', ...xsrfHeaders()},
        })
            .then((response) => {
                if (!response.ok) {
                    throw new Error(t('vue-table-builder::table.row_actions.error'))
                }

                reload()
            })
            .catch((exception) => {
                actionError.value = exception instanceof Error ? exception.message : String(exception)
            })
            .finally(() => {
                finishRowAction()
            })

        return
    }

    let started = false

    router.visit(action.url, {
        method: action.method,
        preserveScroll: true,
        ...action.visit,
        onStart: () => {
            started = true
        },
        onFinish: () => {
            finishRowAction()
        },
        onError: (errors) => {
            actionError.value = Object.values(errors)[0] ?? t('vue-table-builder::table.row_actions.error')
        },
    })

    if (!started) {
        finishRowAction()
    }
}

const isFiltered = computed(() =>
    (table.value.filters ?? []).some((filter) => !filter.toggle && Boolean(filter.value) && filter.value !== '..')
    || Object.values(table.value.searchInputs ?? {}).some((searchInput) => Boolean(searchInput?.value))
)

const resolvedEmptyState = computed<EmptyState>(() => ({...(table.value.emptyState ?? {}), ...(props.emptyState ?? {})}))

const emptyTitle = computed(() => {
    const state = resolvedEmptyState.value

    if (isFiltered.value) {
        return state.filteredTitle || state.title || t('vue-table-builder::table.no_results')
    }

    return state.title || t('vue-table-builder::table.no_results')
})

const emptyDescription = computed(() => {
    const state = resolvedEmptyState.value

    return (isFiltered.value ? state.filteredDescription : state.description) || null
})

const filterDropdownOpen = ref(false)

const actionError = ref<string | null>(null)

const sortedByAnotherColumn = computed(() =>
    table.value.columns.some((column) => sortFor(column) && column.key !== table.value.reorder?.column)
)

const showsReorderHandles = computed(() => {
    if (table.value.reorder) {
        return !sortedByAnotherColumn.value
    }

    return props.reorderable
})

const draggedIndex = ref<number | null>(null)
const overIndex = ref<number | null>(null)

const rowColspan = computed(() =>
    visibleColumns.value.length
    + (bulkActions.value.length > 0 ? 1 : 0)
    + (hasActions.value ? 1 : 0)
    + (showsReorderHandles.value ? 1 : 0)
)

function startRowDrag(index: number, event: DragEvent): void {
    draggedIndex.value = index

    if (!event.dataTransfer) {
        return
    }

    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', String(index))

    const row = (event.target as HTMLElement | null)?.closest('tr')

    if (row) {
        event.dataTransfer.setDragImage(row, 0, 0)
    }
}

function dragOverRow(index: number, event: DragEvent): void {
    if (draggedIndex.value === null) {
        return
    }

    event.preventDefault()
    overIndex.value = index
}

function dropOnRow(index: number, event: DragEvent): void {
    event.preventDefault()

    const from = draggedIndex.value

    endRowDrag()

    if (from === null || from === index) {
        return
    }

    emit('reorder', {from, to: index, row: table.value.data[from]})

    persistReorder(from, index)
}

function persistReorder(from: number, to: number): void {
    const config = table.value.reorder

    if (!config?.url) {
        return
    }

    const key = config.key || rowKeyName.value
    const payload = {
        id: rawRowValue(table.value.data[from], key),
        to: rawRowValue(table.value.data[to], key),
    }

    actionError.value = null

    if (props.transport === 'http') {
        fetch(config.url, {
            method: 'POST',
            credentials: 'same-origin',
            headers: {'Content-Type': 'application/json', Accept: 'application/json', ...xsrfHeaders()},
            body: JSON.stringify(payload),
        })
            .then((response) => {
                if (!response.ok) {
                    throw new Error(t('vue-table-builder::table.reorder.error'))
                }

                reload()
            })
            .catch((exception) => {
                actionError.value = exception instanceof Error ? exception.message : String(exception)
            })

        return
    }

    router.post(config.url, payload, {
        preserveScroll: true,
        preserveState: true,
        ...(props.only ? {only: props.only} : {}),
        onError: (errors) => {
            actionError.value = Object.values(errors)[0] ?? t('vue-table-builder::table.reorder.error')
        },
    })
}

function endRowDrag(): void {
    draggedIndex.value = null
    overIndex.value = null
}

function handleFilterChange(key: string, value: string) {
    filterDropdownOpen.value = false
    applyFilter(key, value)
}

interface PendingMultipleFilter {
    values: string[]
    requests: number
}

const pendingMultipleFilters = ref<Record<string, PendingMultipleFilter>>({})

function splitFilterValue(value: unknown): string[] {
    return String(value ?? '')
        .split(',')
        .map((part) => part.trim())
        .filter((part) => part !== '')
}

function dropPendingMultipleFilter(key: string): void {
    const {[key]: _dropped, ...rest} = pendingMultipleFilters.value

    pendingMultipleFilters.value = rest
}

watch(() => table.value.filters, (filters) => {
    (filters ?? []).forEach((filter) => {
        const pending = pendingMultipleFilters.value[filter.key]

        if (pending && splitFilterValue(filter.value).join(',') === pending.values.join(',')) {
            dropPendingMultipleFilter(filter.key)
        }
    })
})

function multipleFilterOptions(filter: Filter): FilterOption[] {
    return filterOptions(filter)
        .map((option) => ({value: String(option.value), label: option.label}))
        .filter((option) => option.value !== '')
}

function selectedFilterValues(filter: Filter): string[] {
    return pendingMultipleFilters.value[filter.key]?.values ?? splitFilterValue(filter.value)
}

function multipleFilterSummary(filter: Filter): string {
    const selected = new Set(selectedFilterValues(filter))
    const labels = multipleFilterOptions(filter)
        .filter((option) => selected.has(option.value))
        .map((option) => option.label)

    if (labels.length === 0) {
        return filterOptions(filter).find((option) => String(option.value) === '')?.label ?? filter.label
    }

    return labels.join(', ')
}

function finishMultipleFilterRequest(key: string): void {
    const pending = pendingMultipleFilters.value[key]

    if (!pending) {
        return
    }

    if (pending.requests <= 1) {
        return dropPendingMultipleFilter(key)
    }

    pendingMultipleFilters.value = {...pendingMultipleFilters.value, [key]: {...pending, requests: pending.requests - 1}}
}

function toggleMultipleFilterValue(filter: Filter, value: string, checked: boolean): void {
    const selected = new Set(selectedFilterValues(filter))

    if (checked) {
        selected.add(value)
    } else {
        selected.delete(value)
    }

    setMultipleFilterValues(filter, [...selected])
}

function setMultipleFilterValues(filter: Filter, values: string[]): void {
    const selected = new Set(values)

    const next = multipleFilterOptions(filter)
        .map((option) => option.value)
        .filter((optionValue) => selected.has(optionValue))

    const requests = (pendingMultipleFilters.value[filter.key]?.requests ?? 0) + 1

    pendingMultipleFilters.value = {...pendingMultipleFilters.value, [filter.key]: {values: next, requests}}

    applyFilter(filter.key, next.join(','), () => finishMultipleFilterRequest(filter.key))
}

const dropdownFilters = computed<Filter[]>(() => Object.values(table.value.filters ?? {}).filter((filter) => !filter.pinned && !filter.toggle))

const pinnedFilters = computed<Filter[]>(() => Object.values(table.value.filters ?? {}).filter((filter) => filter.pinned && !filter.toggle))

function dateRangePresets(filter: Filter): DateRangePreset[] {
    return filter.type === 'date_range' ? (filter.presets ?? []) as DateRangePreset[] : []
}

function selectFilterPresets(filter: Filter): SelectFilterPreset[] {
    return filter.type === 'select' && filter.multiple ? (filter.presets ?? []) as SelectFilterPreset[] : []
}

function hasSameValues(selected: string[], values: string[]): boolean {
    const wanted = new Set(values.map(String))
    const chosen = new Set(selected)

    return wanted.size === chosen.size && [...wanted].every((value) => chosen.has(value))
}

const filterPresetPills = computed<FilterPresetPill[]>(() => {
    const filters = (table.value.filters ?? []).filter((filter) => selectFilterPresets(filter).length > 0)
    const prefixed = filters.length > 1

    return filters.flatMap((filter) => selectFilterPresets(filter).map((preset, index) => ({
        id: `${filter.key}-${index}`,
        filterKey: filter.key,
        label: prefixed ? `${filter.label}: ${preset.label}` : preset.label,
        values: preset.values.map(String),
        active: hasSameValues(selectedFilterValues(filter), preset.values),
        description: presetOptionLabels(filter, preset.values),
    })))
})

function presetOptionLabels(filter: Filter, values: string[]): string {
    const labels = new Map(multipleFilterOptions(filter).map((option) => [option.value, option.label]))

    return values
        .map((value) => labels.get(String(value)) ?? String(value))
        .join(', ')
}

const toggleFilters = computed<Filter[]>(() => (table.value.filters ?? []).filter((filter) => filter.toggle))

function toggleSegments(filter: Filter): FilterSegment[] {
    const value = String(filter.value ?? '')

    return multipleFilterOptions(filter).map((option) => ({
        id: option.value,
        label: option.label,
        active: option.value === value,
    }))
}

function applyToggleValue(filter: Filter, segment: FilterSegment): void {
    if (segment.active) {
        return
    }

    applyFilter(filter.key, segment.id === filter.defaultValue ? '' : segment.id)
}

function applyFilterPreset(preset: FilterPresetPill): void {
    const filter = (table.value.filters ?? []).find((candidate) => candidate.key === preset.filterKey)

    if (!filter) {
        return
    }

    setMultipleFilterValues(filter, preset.active ? [] : preset.values)
}

const textFilterValues = ref<Record<string, string>>(
    Object.fromEntries(
        (props.table.filters ?? [])
            .filter(filter => filter.type === 'text')
            .map(filter => [filter.key, filter.value ?? ''])
    )
)

const handleTextFilterChange = useDebounceFn(
    (key: string, value: string) => applyFilter(key, value),
    350
)

function splitDateRange(value: string | null | undefined): {from: string; to: string} {
    const text = String(value ?? '')

    if (!text.includes('..')) {
        return {from: '', to: ''}
    }

    const [from = '', to = ''] = text.split('..')

    return {from, to}
}

const dateRangeValues = ref<Record<string, {from: string; to: string}>>(
    Object.fromEntries(
        (props.table.filters ?? [])
            .filter(filter => filter.type === 'date_range')
            .map(filter => [filter.key, splitDateRange(filter.value)])
    )
)

const customDateRanges = ref<Set<string>>(new Set())

function presetSelection(filter: Filter): string {
    const value = filter.value ?? ''

    if (dateRangePresets(filter).some((preset) => preset.key === value)) {
        return value
    }

    const range = splitDateRange(value)

    if (customDateRanges.value.has(filter.key) || range.from || range.to) {
        return 'custom'
    }

    return '..'
}

function showsDateRangeInputs(filter: Filter): boolean {
    return !dateRangePresets(filter).length || presetSelection(filter) === 'custom'
}

function handlePresetChange(filter: Filter, value: string) {
    if (value === 'custom') {
        customDateRanges.value = new Set([...customDateRanges.value, filter.key])

        return
    }

    customDateRanges.value = new Set([...customDateRanges.value].filter((key) => key !== filter.key))
    dateRangeValues.value[filter.key] = {from: '', to: ''}

    handleFilterChange(filter.key, value)
}

function handleDateRangeInput(filter: Filter, part: 'from' | 'to', value: string) {
    const current = dateRangeValues.value[filter.key] ?? {from: '', to: ''}
    const next = {...current, [part]: value}

    dateRangeValues.value[filter.key] = next

    if (next.from || next.to) {
        applyFilter(filter.key, `${next.from}..${next.to}`)

        return
    }

    applyFilter(filter.key, dateRangePresets(filter).length ? '..' : '')
}

function handleTextFilterInput(key: string, value: string) {
    textFilterValues.value[key] = value

    handleTextFilterChange(key, value)
}

function splitNumberRange(value: string | null | undefined): {min: string; max: string} {
    const text = String(value ?? '')

    if (!text.includes('..')) {
        return {min: text, max: text}
    }

    const [min = '', max = ''] = text.split('..')

    return {min, max}
}

const numberRangeValues = ref<Record<string, {min: string; max: string}>>(
    Object.fromEntries(
        (props.table.filters ?? [])
            .filter(filter => filter.type === 'number')
            .map(filter => [filter.key, splitNumberRange(filter.value)])
    )
)

const applyNumberRange = useDebounceFn((key: string, value: string) => applyFilter(key, value), 350)

function handleNumberRangeInput(filter: Filter, part: 'min' | 'max', value: string) {
    const next = {...(numberRangeValues.value[filter.key] ?? {min: '', max: ''}), [part]: value}

    numberRangeValues.value[filter.key] = next

    applyNumberRange(filter.key, next.min || next.max ? `${next.min}..${next.max}` : '')
}

const searchValue = ref(props.table.searchInputs?.global?.value || '')

const handleSearch = useDebounceFn((value: string) => applySearch(value), 350)

watch(searchValue, (newValue) => {
    handleSearch(newValue)
})

function setSearch(term: string): void {
    searchValue.value = term
}

const getCellValue = readCellValue

type EditableColumn = Column & {editable: CellEditor}

function editableColumn(row: any, column: Column): EditableColumn | null {
    const editable = row?.__editable

    if (!table.value.inlineEdit?.url || !column.editable || rowKeyOf(row) === null) {
        return null
    }

    if (editable === null || typeof editable !== 'object' || !(column.key in editable)) {
        return null
    }

    return column as EditableColumn
}

function editableValue(row: any, column: Column): unknown {
    return row?.__editable?.[column.key]
}

function cellUpdated(row: any, column: Column, saved: {value: unknown; display: unknown}): void {
    emit('cell-updated', {key: rowKeyOf(row)!, column: column.key, value: saved.value, display: saved.display, row})

    reloadAfterEdit()
}

function spreadsheetSaved(cells: SpreadsheetSavedCell[]): void {
    cells.forEach((cell) => {
        emit('cell-updated', {key: rowKeyOf(cell.row)!, column: cell.column.key, value: cell.value, display: cell.display, row: cell.row})
    })

    reloadAfterEdit()
}

function reloadAfterEdit(): void {
    if (isHttp.value) {
        refresh()

        return
    }

    reload()
}

const showsTotals = computed(() => Boolean(table.value.totals) && (table.value.data ?? []).length > 0)

function totalFor(key: string): string | number | null {
    return table.value.totals?.values?.[key] ?? null
}

function hasTotal(key: string): boolean {
    return totalFor(key) !== null
}

const showsPagination = computed(() => {
    const pagination = table.value.pagination

    if (!pagination) {
        return false
    }

    if (pagination.last_page > 1) {
        return true
    }

    return pagination.total > 0 && !table.value.hidesPaginationOnSinglePage
})
const showsTopPagination = computed(() => showsPagination.value && props.paginationPosition !== 'bottom')
const showsBottomPagination = computed(() => showsPagination.value && props.paginationPosition !== 'top')

const selectedKeys = ref<Set<RowKey>>(new Set())
const allResultsSelected = ref(false)
const selectedCount = computed(() =>
    allResultsSelected.value && table.value.pagination ? table.value.pagination.total : selectedKeys.value.size
)
const bulkActions = computed(() => table.value.bulkActions ?? [])
const showsBulkActionsBar = computed(() =>
    bulkActions.value.length > 0 && (selectedCount.value > 0 || table.value.bulkActionsAlwaysVisible === true)
)

const pageKeys = computed(() =>
    (table.value.data ?? []).map((row) => rowKeyOf(row)).filter((key): key is RowKey => key !== null)
)

const allVisibleItemsAreSelected = computed(() =>
    allResultsSelected.value ||
    (pageKeys.value.length > 0 && pageKeys.value.every((key) => selectedKeys.value.has(key)))
)

function isRowSelected(row: any): boolean {
    if (allResultsSelected.value) {
        return true
    }

    const key = rowKeyOf(row)

    return key !== null && selectedKeys.value.has(key)
}

const lastClickedKey = ref<RowKey | null>(null)

function rangeKeys(fromKey: RowKey | null, toKey: RowKey): RowKey[] {
    const from = fromKey === null ? -1 : pageKeys.value.indexOf(fromKey)
    const to = pageKeys.value.indexOf(toKey)

    if (from === -1 || to === -1) {
        return [toKey]
    }

    return pageKeys.value.slice(Math.min(from, to), Math.max(from, to) + 1)
}

function clickRowSelection(row: any, event: MouseEvent) {
    const key = rowKeyOf(row)

    if (key === null) {
        return
    }

    const keys = event.shiftKey ? rangeKeys(lastClickedKey.value, key) : [key]
    const select = !isRowSelected(row)
    const next = new Set(allResultsSelected.value ? pageKeys.value : selectedKeys.value)

    allResultsSelected.value = false
    lastClickedKey.value = key

    for (const rangeKey of keys) {
        if (select) {
            next.add(rangeKey)

            continue
        }

        next.delete(rangeKey)
    }

    selectedKeys.value = next
}

function preventShiftTextSelection(event: MouseEvent) {
    if (event.shiftKey) {
        event.preventDefault()
    }
}

function selectCurrentPage() {
    allResultsSelected.value = false
    selectedKeys.value = new Set([...selectedKeys.value, ...pageKeys.value])
}

function selectAllResults() {
    allResultsSelected.value = true
    selectedKeys.value = new Set(pageKeys.value)
}

function resetRowSelection() {
    allResultsSelected.value = false
    selectedKeys.value = new Set()
    lastClickedKey.value = null
}

const rowsAreDraggable = computed(() => props.draggableRows && !showsReorderHandles.value)

const draggingKeys = ref<Set<RowKey>>(new Set())

const rowDragAttributes = computed(() =>
    (table.value.data ?? []).map((row): {draggable?: 'true'} =>
        rowsAreDraggable.value && rowKeyOf(row) !== null
            ? {draggable: 'true'}
            : {}
    )
)

watch(pageKeys, (keys, previousKeys) => {
    if (keys.length === previousKeys.length && keys.every((key, index) => key === previousKeys[index])) {
        return
    }

    draggingKeys.value = new Set()
})

const NO_ROW_DRAG = 'a, [data-no-row-drag]'

let rowDragOrigin: EventTarget | null = null

function noteRowDragOrigin(event: MouseEvent): void {
    rowDragOrigin = event.target
}

function startsOnRow(event: DragEvent): boolean {
    if (event.target !== event.currentTarget) {
        return false
    }

    return !(rowDragOrigin instanceof Element && rowDragOrigin.closest(NO_ROW_DRAG))
}

function startRowsDrag(row: any, event: DragEvent): void {
    const key = rowKeyOf(row)

    if (!rowsAreDraggable.value || key === null || !startsOnRow(event)) {
        return
    }

    const keys = draggedRowKeys(key, isRowSelected(row), selectedKeys.value, pageKeys.value)
    const keySet = new Set(keys)

    draggingKeys.value = keySet

    if (event.dataTransfer) {
        event.dataTransfer.effectAllowed = 'move'
        event.dataTransfer.setData(TABLE_BUILDER_ROWS_MIME, JSON.stringify(keys))
    }

    emit('row-drag-start', {
        keys,
        rows: (table.value.data ?? []).filter((dataRow) => {
            const dataKey = rowKeyOf(dataRow)

            return dataKey !== null && keySet.has(dataKey)
        }),
        event,
    })
}

function endRowsDrag(event: DragEvent): void {
    if (draggingKeys.value.size === 0) {
        return
    }

    const keys = Array.from(draggingKeys.value)

    draggingKeys.value = new Set()

    emit('row-drag-end', {keys, event})
}

function isRowBeingDragged(row: any): boolean {
    const key = rowKeyOf(row)

    return key !== null && draggingKeys.value.has(key)
}

const filterState = computed(() => JSON.stringify({
    filters: (table.value.filters ?? []).map((filter) => [filter.key, filter.value || null]),
    search: Object.entries(table.value.searchInputs ?? {}).map(([key, input]) => [key, input?.value || null]),
}))

watch(filterState, () => resetRowSelection())

function rowLinkFor(index: number): string | null {
    return table.value.rowLinks?.[index] || null
}

const rowLinkMethod = computed(() => table.value.rowLinkMethod ?? 'get')

const rowLinkSendsRequest = computed(() => rowLinkMethod.value !== 'get')

const rowLinkBusy = ref(false)

const rowLinkIsButton = computed(() => table.value.rowLinkType === 'modal' || rowLinkSendsRequest.value)

const HTML_ENTITIES: Record<string, string> = {amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' '}

function decodeEntity(entity: string, name: string): string {
    if (!name.startsWith('#')) {
        return HTML_ENTITIES[name.toLowerCase()] ?? entity
    }

    const hexadecimal = name[1] === 'x' || name[1] === 'X'
    const codePoint = Number.parseInt(name.slice(hexadecimal ? 2 : 1), hexadecimal ? 16 : 10)

    return codePoint > 0 && codePoint <= 0x10FFFF ? String.fromCodePoint(codePoint) : entity
}

function plainText(value: unknown): string {
    if (value === null || value === undefined || typeof value === 'object') {
        return ''
    }

    return String(value)
        .replace(/<[^>]*>/g, ' ')
        .replace(/&(#x[0-9a-f]+|#[0-9]+|[a-z]+);/gi, decodeEntity)
        .replace(/\s+/g, ' ')
        .trim()
}

function containsLink(value: unknown): boolean {
    return typeof value === 'string' && /<a[\s>]/i.test(value)
}

function showsRowLink(row: any, index: number): boolean {
    const column = visibleColumns.value[0]

    return Boolean(rowLinkFor(index)) && !(column && (containsLink(getCellValue(row, column.key)) || columnLinkFor(index, column.key)))
}

function columnLinkFor(index: number, key: string): string | null {
    const url = table.value.columnLinks?.[index]?.[key] || null

    if (!url || containsLink(getCellValue(table.value.data?.[index], key))) {
        return null
    }

    return url
}

function followColumnLink(url: string, event: MouseEvent): void {
    event.stopPropagation()

    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
        return
    }

    event.preventDefault()
    router.visit(url)
}

function rowLinkLabel(row: any, index: number): string {
    const column = visibleColumns.value[0]
    const text = column && !column.boolean ? plainText(getCellValue(row, column.key)) : ''

    return text || `${t('row')} ${index + 1}`
}

function followRowLink(index: number, event: MouseEvent): void {
    event.stopPropagation()

    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
        return
    }

    event.preventDefault()
    handleRowClick(index)
}

function openSpreadsheetRow(index: number, event: MouseEvent): void {
    if (rowLinkIsButton.value) {
        handleRowClick(index)

        return
    }

    followRowLink(index, event)
}

const COLUMN_LINK_CLASS = 'text-primary underline-offset-4 hover:underline'

const CHECKBOX_CLASS = 'relative h-4 w-4 pointer-coarse:after:absolute pointer-coarse:after:-inset-3'

const ROW_LINK_FOCUS = 'has-[[data-row-link]:focus-visible]:bg-muted has-[[data-row-link]:focus-visible]:outline-2 has-[[data-row-link]:focus-visible]:-outline-offset-2 has-[[data-row-link]:focus-visible]:outline-ring'

function handleRowClick(index: number) {
    if (!table.value.rowLinks || !table.value.rowLinks[index]) return

    const url = table.value.rowLinks[index]

    if (rowLinkSendsRequest.value) {
        if (rowLinkBusy.value) {
            return
        }

        router.visit(url, {
            method: rowLinkMethod.value,
            onStart: () => {
                rowLinkBusy.value = true
            },
            onFinish: () => {
                rowLinkBusy.value = false
            },
        })

        return
    }

    if (table.value.rowLinkTarget === '_blank') {
        window.open(url, '_blank', 'noopener')

        return
    }

    if (table.value.rowLinkType === 'modal') {
        fetch(url, {headers: {Accept: 'application/json'}})
            .then((r) => r.json())
            .then((data) => window.dispatchEvent(new CustomEvent('table-builder:open-modal', {detail: data})))

        return
    }

    if (table.value.rowLinkType === 'href') {
        window.location.href = url

        return
    }

    router.visit(url)
}

function handlePerPageChange(value: string) {
    applyPerPage(value)
}

function navigatePage(direction: -1 | 1) {
    applyPage(direction)
}

async function failureMessage(response: Response, fallback: string): Promise<string> {
    const body = await response.json().catch(() => null)
    const firstError = body?.errors ? Object.values(body.errors).flat()[0] : null

    if (typeof firstError === 'string' && firstError) {
        return firstError
    }

    return typeof body?.message === 'string' && body.message ? body.message : fallback
}

function bulkConfirmation(action: BulkAction): string | null {
    if (!action.confirm) {
        return null
    }

    return typeof action.confirm === 'string' ? action.confirm : t('vue-table-builder::table.bulk_actions.confirm')
}

type BulkPayload = {ids: (string | number)[], state?: string, choice?: string}

function bulkPayload(): BulkPayload | null {
    if (allResultsSelected.value) {
        return {ids: ['*'], state: stateParams().toString()}
    }

    const ids = Array.from(selectedKeys.value)

    return ids.length > 0 ? {ids} : null
}

const choiceAction = ref<BulkAction | null>(null)
const chosenValue = ref('')

const choiceDialogOpen = computed({
    get: () => choiceAction.value !== null,
    set: (open: boolean) => {
        if (!open) {
            choiceAction.value = null
        }
    },
})

function choiceDialogTitle(action: BulkAction): string {
    return typeof action.confirm === 'string' && action.confirm ? action.confirm : action.label
}

function submitChoice(): void {
    const action = choiceAction.value
    const payload = bulkPayload()

    if (!action || !payload || !chosenValue.value) {
        return
    }

    choiceAction.value = null

    postBulkAction(action, {...payload, choice: chosenValue.value})
}

async function performBulkAction(action: BulkAction) {
    const payload = bulkPayload()

    if (!payload) {
        return
    }

    if (action.choices?.length) {
        chosenValue.value = ''
        choiceAction.value = action

        return
    }

    const confirmation = bulkConfirmation(action)

    if (confirmation && !(await confirmed(confirmation, {
        text: action.confirmText || null,
        confirmButton: action.confirmButton || null,
        cancelButton: action.cancelButton || null,
    }))) {
        return
    }

    postBulkAction(action, payload)
}

function postBulkAction(action: BulkAction, payload: BulkPayload): void {
    actionError.value = null

    if (props.transport === 'http') {
        fetch(action.url, {
            method: 'POST',
            credentials: 'same-origin',
            headers: {'Content-Type': 'application/json', Accept: 'application/json', ...xsrfHeaders()},
            body: JSON.stringify(payload),
        })
            .then(async (response) => {
                if (!response.ok) {
                    throw new Error(await failureMessage(response, t('vue-table-builder::table.bulk_actions.error')))
                }

                resetRowSelection()
                reload()
            })
            .catch((exception) => {
                actionError.value = exception instanceof Error ? exception.message : String(exception)
            })

        return
    }

    router.post(action.url, payload, {
        preserveScroll: true,
        onSuccess: () => resetRowSelection(),
        onError: (errors) => {
            actionError.value = Object.values(errors)[0] ?? t('vue-table-builder::table.bulk_actions.error')
        },
    })
}

const KNOWN_LAYOUTS: TableLayout[] = ['table', 'grid', 'spreadsheet']
const DEFAULT_TOGGLE_LAYOUTS: TableLayout[] = ['table', 'grid']

function knownLayout(layout: unknown): TableLayout {
    return KNOWN_LAYOUTS.includes(layout as TableLayout) ? layout as TableLayout : 'table'
}

const defaultLayout = computed<TableLayout>(() => knownLayout(props.table.defaultLayout ?? props.table.layout))

const toggleLayouts = computed<TableLayout[]>(() => {
    const layouts = (props.table.layouts ?? []).filter((layout) => KNOWN_LAYOUTS.includes(layout))

    return layouts.length > 1 ? layouts : DEFAULT_TOGGLE_LAYOUTS
})

const LAYOUT_ICONS: Record<TableLayout, typeof List> = {
    table: List,
    grid: LayoutGrid,
    spreadsheet: Sheet,
}

const layoutQueryKey = computed(() =>
    props.table.queryKeys?.layout ?? (tableName.value !== 'default' ? `${tableName.value}_layout` : 'layout')
)

function initialChoice(): TableLayout | null {
    if (!props.table.layoutToggle) {
        return null
    }

    if (props.transport !== 'http' && typeof window !== 'undefined') {
        const requested = new URLSearchParams(window.location.search).get(layoutQueryKey.value)

        if (toggleLayouts.value.includes(requested as TableLayout)) {
            return requested as TableLayout
        }
    }

    const served = knownLayout(props.table.layout)

    return served !== defaultLayout.value ? served : null
}

const BREAKPOINT_WIDTHS: Record<Breakpoint, string> = {
    sm: '40rem',
    md: '48rem',
    lg: '64rem',
    xl: '80rem',
}

function breakpointWidth(breakpoint: Breakpoint): string {
    if (typeof document === 'undefined') {
        return BREAKPOINT_WIDTHS[breakpoint]
    }

    const themed = getComputedStyle(document.documentElement).getPropertyValue(`--breakpoint-${breakpoint}`).trim()

    return themed || BREAKPOINT_WIDTHS[breakpoint]
}

const gridBelowQuery = computed(() => {
    const breakpoint = table.value.gridBelow

    if (!breakpoint || !(breakpoint in BREAKPOINT_WIDTHS)) {
        return 'not all'
    }

    return `not all and (min-width: ${breakpointWidth(breakpoint)})`
})

const belowGridBreakpoint = useMediaQuery(gridBelowQuery)

const bulkBarIsCompact = useMediaQuery(computed(() => `not all and (min-width: ${breakpointWidth('md')}), (pointer: coarse)`))

const barBulkActions = computed(() => bulkBarIsCompact.value ? [] : bulkActions.value.filter((action) => action.button === true))

const menuBulkActions = computed(() => bulkBarIsCompact.value ? bulkActions.value : bulkActions.value.filter((action) => action.button !== true))

const selectionPresets = computed<SelectionPreset[]>(() => table.value.selectionPresets ?? [])

function selectionPresetKeys(preset: SelectionPreset): RowKey[] {
    return (table.value.data ?? [])
        .filter((row) => Array.isArray(row?.__selectionPresets) && row.__selectionPresets.includes(preset.key))
        .map((row) => rowKeyOf(row))
        .filter((key): key is RowKey => key !== null)
}

const BULK_BAR_BUTTON = 'h-7 px-2.5 text-xs has-[>svg]:px-2 pointer-coarse:h-10'

function selectedCountLabel(): string {
    const noun = table.value.selectionNoun

    if (!noun) {
        return t('vue-table-builder::table.bulk_actions.selected_count', {'count': selectedCount.value})
    }

    return t('vue-table-builder::table.bulk_actions.selected_simple', {
        'count': selectedCount.value,
        'type': selectedCount.value === 1 ? noun.singular : noun.plural,
    })
}

function bulkIconOf(name: string | null | undefined) {
    return resolveRowActionIcon(name, props.rowActionIcons)
}

function applySelectionPreset(preset: SelectionPreset): void {
    allResultsSelected.value = false
    lastClickedKey.value = null
    selectedKeys.value = new Set(selectionPresetKeys(preset))
}

const automaticLayout = computed<TableLayout>(() => belowGridBreakpoint.value ? 'grid' : defaultLayout.value)

const chosenLayout = ref<TableLayout | null>(initialChoice())
const layout = computed<TableLayout>(() => chosenLayout.value ?? automaticLayout.value)
const isGrid = computed(() => layout.value === 'grid')
const isSpreadsheet = computed(() => layout.value === 'spreadsheet')

function setLayout(next: TableLayout): void {
    if (next === layout.value) {
        return
    }

    chosenLayout.value = next === automaticLayout.value ? null : next

    if (props.transport === 'http' || typeof window === 'undefined') {
        return
    }

    const params = new URLSearchParams(window.location.search)

    if (chosenLayout.value === null) {
        params.delete(layoutQueryKey.value)
    } else {
        params.set(layoutQueryKey.value, next)
    }

    const search = params.toString()

    router.replace({
        url: `${window.location.pathname}${search ? `?${search}` : ''}${window.location.hash}`,
        preserveState: true,
        preserveScroll: true,
    })
}

const sortableColumns = computed(() => table.value.columns.filter((column) => column.sortable))
const showsSortSelect = computed(() => isGrid.value && sortableColumns.value.length > 0)
const sortSelectValue = computed(() => currentSortValue() ?? '')
function filterOptions(filter: Filter): FilterOption[] {
    if (filter.optionList) {
        return filter.optionList
    }

    return Object.entries(filter.options).map(([value, label]) => ({value, label}))
}

const showsDefaultSortOption = computed(() => {
    const defaultSortKey = (table.value.defaultSort ?? '').replace(/^-/, '')

    return !defaultSortKey || !sortableColumns.value.some((column) => column.key === defaultSortKey)
})

const DEFAULT_GRID_CLASS = 'grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6'
const DEFAULT_GRID_BELOW_CLASS = 'grid-cols-1 sm:grid-cols-2'

const tileGridClass = computed(() => props.gridClass ?? (chosenLayout.value === null && belowGridBreakpoint.value ? DEFAULT_GRID_BELOW_CLASS : DEFAULT_GRID_CLASS))

function handleSortSelect(value: string): void {
    applySortValue(value || null)
}

function tileTitleColumn() {
    return visibleColumns.value[0] ?? null
}

const tileMetaColumns = computed(() => visibleColumns.value.slice(1))

function rowSelectionLabel(row: any, index: number): string {
    return t('vue-table-builder::table.select_row', {label: rowLinkLabel(row, index)})
}

useTablePolling({
    seconds: computed(() => table.value.poll),
    paused: computed(() =>
        selectedCount.value > 0
        || choiceAction.value !== null
        || awaitingConfirmation.value
        || actionRunning.value
        || loading.value
        || draggedIndex.value !== null
    ),
    refresh,
})
</script>

<template>
    <div>
        <DefineFilterControl v-slot="{filter, inline}">
            <Input
                v-if="filter.type === 'text'"
                class="w-full pointer-coarse:h-10"
                :model-value="textFilterValues[filter.key] ?? ''"
                :placeholder="inline ? undefined : filter.label"
                :aria-label="filter.label"
                :data-testid="`table-filter-${filter.key}`"
                @update:model-value="(value: string | number) => handleTextFilterInput(filter.key, String(value))"
            />

            <Input
                v-else-if="filter.type === 'date'"
                type="date"
                class="w-full pointer-coarse:h-10"
                :model-value="filter.value ?? ''"
                :data-filter-key="filter.key"
                @change="(e: Event) => handleFilterChange(filter.key, (e.target as HTMLInputElement).value)"
            />

            <div
                v-else-if="filter.type === 'date_range'"
                :class="inline ? 'flex flex-wrap items-center gap-2' : 'flex flex-col gap-2'"
                :data-filter-range="filter.key"
            >
                <select
                    v-if="dateRangePresets(filter).length"
                    :class="inline ? 'w-auto' : 'w-full'"
                    class="rounded-md border border-input bg-transparent px-3 py-2 shadow-xs outline-none pointer-coarse:h-10 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 dark:bg-background"
                    :value="presetSelection(filter)"
                    :data-filter-preset="filter.key"
                    @change="(e) => handlePresetChange(filter, (e.target as HTMLSelectElement).value)">
                    <option value="..">{{ t('vue-table-builder::table.filters.any') }}</option>
                    <option v-for="preset in dateRangePresets(filter)" :key="preset.key" :value="preset.key">
                        {{ preset.label }}
                    </option>
                    <option value="custom">{{ t('vue-table-builder::table.filters.custom') }}</option>
                </select>
                <template v-if="showsDateRangeInputs(filter)">
                    <Input
                        type="date"
                        :class="cn('pointer-coarse:h-10', inline ? 'w-36' : 'w-full')"
                        :aria-label="`${filter.label} ${t('vue-table-builder::table.filters.from')}`"
                        :model-value="dateRangeValues[filter.key]?.from ?? ''"
                        :data-filter-key="`${filter.key}.from`"
                        @change="(e: Event) => handleDateRangeInput(filter, 'from', (e.target as HTMLInputElement).value)"
                    />
                    <Input
                        type="date"
                        :class="cn('pointer-coarse:h-10', inline ? 'w-36' : 'w-full')"
                        :aria-label="`${filter.label} ${t('vue-table-builder::table.filters.to')}`"
                        :model-value="dateRangeValues[filter.key]?.to ?? ''"
                        :data-filter-key="`${filter.key}.to`"
                        @change="(e: Event) => handleDateRangeInput(filter, 'to', (e.target as HTMLInputElement).value)"
                    />
                </template>
            </div>

            <div
                v-else-if="filter.type === 'number'"
                class="flex items-center gap-2"
                :data-filter-number="filter.key"
            >
                <Input
                    v-for="part in (['min', 'max'] as const)"
                    :key="part"
                    type="number"
                    step="any"
                    inputmode="decimal"
                    :class="cn('pointer-coarse:h-10', inline ? 'w-24' : 'w-full')"
                    :aria-label="`${filter.label} ${t(`vue-table-builder::table.filters.${part}`)}`"
                    :placeholder="t(`vue-table-builder::table.filters.${part}`)"
                    :model-value="numberRangeValues[filter.key]?.[part] ?? ''"
                    :data-filter-key="`${filter.key}.${part}`"
                    @update:model-value="(value: string | number) => handleNumberRangeInput(filter, part, String(value))"
                />
            </div>

            <MultipleSelectFilter
                v-else-if="filter.type === 'select' && filter.multiple"
                :filter-key="filter.key"
                :label="filter.label"
                :summary="multipleFilterSummary(filter)"
                :options="multipleFilterOptions(filter)"
                :selected="selectedFilterValues(filter)"
                @toggle="(value: string, checked: boolean) => toggleMultipleFilterValue(filter, value, checked)"
                @only="(value: string) => setMultipleFilterValues(filter, [value])"
                @clear="setMultipleFilterValues(filter, [])"
                :floating="inline"
            />

            <select
                v-else
                class="w-full rounded-md border border-input bg-transparent px-3 py-2 shadow-xs outline-none pointer-coarse:h-10 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 dark:bg-background"
                :value="filter.value || ''"
                :data-testid="`table-filter-${filter.key}`"
                @change="(e) => handleFilterChange(filter.key, (e.target as HTMLSelectElement).value)">
                <option v-for="option in filterOptions(filter)" :key="option.value"
                        :value="option.value">
                    {{ option.label }}
                </option>
            </select>
        </DefineFilterControl>
        <div class="flex flex-wrap items-center gap-x-4 gap-y-2 pt-2 pb-4" :data-search-placement="searchAbove ? 'above' : 'inline'">
            <div v-if="searchAbove" class="basis-full" data-table-search-wrapper>
                <TableSearch v-model="searchValue" :placeholder="table.searchInputs?.global?.label" :syntax="table.searchSyntax"/>
            </div>
            <div class="flex flex-1 flex-wrap items-center gap-2">
                <FilterSegments
                    v-for="(filter, index) in toggleFilters"
                    :key="`${filter.key}-${index}`"
                    :label="filter.label"
                    :name="filter.key"
                    :segments="toggleSegments(filter)"
                    :disabled="loading"
                    @select="(segment: FilterSegment) => applyToggleValue(filter, segment)"
                />
                <FilterSegments
                    v-if="filterPresetPills.length"
                    :label="t('vue-table-builder::table.filters.presets')"
                    name="presets"
                    :segments="filterPresetPills"
                    :disabled="loading"
                    @select="applyFilterPreset"
                />
                <!-- Filter dropdown -->
                <DropdownMenu v-if="dropdownFilters.length > 0"
                              v-model:open="filterDropdownOpen">
                    <DropdownMenuTrigger as-child>
                        <Button variant="outline" class="pointer-coarse:h-10" :aria-label="t('vue-table-builder::table.filters.toggle')" data-filter-toggle data-testid="table-filter">
                            <Funnel class="h-4 w-4" aria-hidden="true"/>
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start" class="max-h-[var(--reka-dropdown-menu-content-available-height)] w-64 overflow-auto">
                        <div v-for="(filter, index) in dropdownFilters" :key="`${filter.key}-${index}`" class="p-2">
                            <label class="mb-2 block text-sm font-medium capitalize">{{ filter.label }}</label>

                            <ReuseFilterControl :filter="filter" :inline="false"/>
                        </div>
                    </DropdownMenuContent>
                </DropdownMenu>
                <div
                    v-for="(filter, index) in pinnedFilters"
                    :key="`${filter.key}-${index}`"
                    class="flex w-full items-center gap-2 sm:w-auto"
                    :data-pinned-filter="filter.key"
                >
                    <span class="shrink-0 text-sm font-medium capitalize">{{ filter.label }}</span>
                    <div :class="cn('min-w-0 flex-1 sm:flex-none', ['date_range', 'number'].includes(filter.type) ? 'sm:w-auto' : 'sm:w-52')">
                        <ReuseFilterControl :filter="filter" :inline="true"/>
                    </div>
                </div>
                <!-- Search Input -->
                <div v-if="table.searchInputs?.global && !searchAbove" class="flex-1" data-table-search-wrapper>
                    <TableSearch v-model="searchValue" :placeholder="table.searchInputs?.global?.label" :syntax="table.searchSyntax"/>
                </div>
            </div>
            <div class="flex flex-wrap items-center justify-end gap-2">
                <TablePagination
                    v-if="showsTopPagination"
                    compact
                    :pagination="table.pagination!"
                    :per-page-options="table.perPageOptions"
                    @update:per-page="handlePerPageChange"
                    @navigate="navigatePage"
                />

                <slot name="toolbar" />

                <Button v-if="table.export?.url" variant="outline" class="pointer-coarse:h-10" as-child>
                    <a :href="table.export.url" download data-table-export @click="prepareExport">
                        <Download class="h-4 w-4"/>
                        {{ table.export.label }}
                    </a>
                </Button>

                <select
                    v-if="showsSortSelect"
                    class="h-9 rounded-md border border-input bg-transparent px-3 text-sm shadow-xs outline-none pointer-coarse:h-10 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 dark:bg-background"
                    :aria-label="t('vue-table-builder::table.sort.label')"
                    :value="sortSelectValue"
                    data-table-sort
                    @change="(e) => handleSortSelect((e.target as HTMLSelectElement).value)">
                    <option v-if="showsDefaultSortOption" value="">{{ t('vue-table-builder::table.sort.default') }}</option>
                    <template v-for="column in sortableColumns" :key="column.key">
                        <option :value="column.key">{{ t('vue-table-builder::table.sort.asc', {column: column.label}) }}</option>
                        <option :value="`-${column.key}`">{{ t('vue-table-builder::table.sort.desc', {column: column.label}) }}</option>
                    </template>
                </select>

                <div v-if="table.layoutToggle" class="inline-flex rounded-md border" role="group" :aria-label="t('vue-table-builder::table.layout.toggle')" data-layout-toggle>
                    <Button
                        v-for="option in toggleLayouts"
                        :key="option"
                        type="button"
                        size="icon"
                        variant="ghost"
                        class="rounded-none first:rounded-l-md last:rounded-r-md pointer-coarse:size-10"
                        :class="layout === option ? 'bg-muted text-foreground' : 'text-muted-foreground'"
                        :aria-pressed="layout === option ? 'true' : 'false'"
                        :aria-label="t(`vue-table-builder::table.layout.${option}`)"
                        :title="t(`vue-table-builder::table.layout.${option}`)"
                        :data-layout="option"
                        @click="setLayout(option)"
                    >
                        <component :is="LAYOUT_ICONS[option]" class="h-4 w-4" aria-hidden="true"/>
                    </Button>
                </div>

                <DropdownMenu v-if="columnSelector">
                    <DropdownMenuTrigger as-child>
                        <Button variant="outline" class="ml-auto pointer-coarse:h-10" data-testid="table-columns">
                            {{ t('vue-table-builder::table.columns') }}
                            <ChevronDown class="ml-2 h-4 w-4"/>
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                        <DropdownMenuCheckboxItem
                            v-for="column in table.columns.filter((column) => column.can_be_hidden)" :key="column.key"
                            class="capitalize" :model-value="! hiddenColumns.has(column.key)"
                            @update:model-value="(checked) => toggleColumn(column.key, checked)">
                            {{ column.label }}
                        </DropdownMenuCheckboxItem>
                    </DropdownMenuContent>
                </DropdownMenu>
            </div>
        </div>

        <div v-if="transportError"
             class="mb-4 rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive">
            {{ transportError }}
        </div>

        <div v-if="actionError"
             class="mb-4 rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive">
            {{ actionError }}
        </div>

        <div v-if="showsBulkActionsBar"
             data-bulk-actions-bar
             :data-selected-count="selectedCount"
             class="mb-4 flex min-w-0 flex-wrap items-start gap-2 rounded-md border bg-muted px-3 py-2">
            <div class="flex min-w-0 max-w-full flex-col gap-1" data-bulk-selection-group>
                <span class="truncate text-sm font-medium" data-bulk-selected-count>
                    {{ selectedCountLabel() }}
                </span>
                <div v-if="selectionPresets.length > 0 || menuBulkActions.length === 0"
                     class="-ml-2 flex min-w-0 flex-wrap items-center gap-2">
                    <Button v-for="preset in selectionPresets" :key="preset.key"
                            variant="ghost" size="sm" :class="BULK_BAR_BUTTON"
                            data-selection-preset
                            :disabled="selectionPresetKeys(preset).length === 0"
                            @click="applySelectionPreset(preset)">
                        <component :is="bulkIconOf(preset.icon)" v-if="bulkIconOf(preset.icon)" aria-hidden="true"/>
                        {{ preset.label }}
                    </Button>
                    <Button v-if="menuBulkActions.length === 0" variant="ghost" size="sm" :class="BULK_BAR_BUTTON"
                            data-bulk-clear-selection
                            :disabled="selectedCount === 0"
                            @click="resetRowSelection">
                        <X aria-hidden="true"/>
                        {{ t('vue-table-builder::table.bulk_actions.clear_selection') }}
                    </Button>
                </div>
            </div>
            <div v-if="barBulkActions.length > 0 || menuBulkActions.length > 0"
                 :class="['flex max-w-full flex-1 basis-0 flex-wrap items-center justify-end gap-2', barBulkActions.length > 0 ? 'min-w-64' : 'min-w-fit']"
                 data-bulk-action-group>
                <Button v-for="action in barBulkActions" :key="action.key"
                        variant="outline" size="sm" :class="BULK_BAR_BUTTON"
                        data-bulk-action-button
                        :disabled="selectedCount === 0"
                        @click="performBulkAction(action)">
                    <component :is="bulkIconOf(action.icon)" v-if="bulkIconOf(action.icon)" aria-hidden="true"/>
                    {{ action.label }}
                </Button>
                <DropdownMenu v-if="menuBulkActions.length > 0">
                    <DropdownMenuTrigger as-child :disabled="selectedCount === 0">
                        <Button variant="outline" size="sm" :class="BULK_BAR_BUTTON" :disabled="selectedCount === 0">
                            {{ t('vue-table-builder::table.bulk_actions.title') }}
                            <ChevronDown aria-hidden="true"/>
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                        <DropdownMenuItem v-for="action in menuBulkActions" :key="action.key"
                                          @click="() => performBulkAction(action)">
                            <component :is="bulkIconOf(action.icon)" v-if="bulkIconOf(action.icon)" class="size-4" aria-hidden="true"/>
                            {{ action.label }}
                        </DropdownMenuItem>
                        <DropdownMenuSeparator/>
                        <DropdownMenuItem @click="resetRowSelection">
                            <X class="size-4" aria-hidden="true"/>
                            {{ t('vue-table-builder::table.bulk_actions.clear_selection') }}
                        </DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>
            </div>
        </div>

        <div v-if="isGrid" :class="loading ? 'opacity-60 transition-opacity' : ''" :aria-busy="loading" data-table-grid>
            <div v-if="bulkActions.length > 0 && table.data && table.data.length > 0" class="mb-3 flex items-center text-sm">
                <SelectAllMenu
                    :checked="allVisibleItemsAreSelected"
                    :selected-count="selectedCount"
                    :page-count="table.data.length"
                    :total="table.pagination ? table.pagination.total : null"
                    @clear="resetRowSelection"
                    @select-page="selectCurrentPage"
                    @select-all="selectAllResults"
                >
                    <span class="text-muted-foreground">{{ t('vue-table-builder::table.bulk_actions.title') }}</span>
                </SelectAllMenu>
            </div>

            <div v-if="pending && (!table.data || table.data.length === 0)" :class="['grid gap-3', tileGridClass]" data-testid="table-loading" aria-busy="true">
                <div v-for="placeholder in 4" :key="placeholder" class="h-32 animate-pulse rounded-lg bg-muted" />
            </div>
            <div v-else-if="!table.data || table.data.length === 0" class="rounded-md border bg-card p-6 text-center text-muted-foreground" data-testid="table-empty" data-empty-state>
                <slot
                    name="empty"
                    :filtered="isFiltered"
                    :title="emptyTitle"
                    :description="emptyDescription"
                    :reset="resetFilters"
                >
                    <p :class="emptyDescription ? 'font-medium text-foreground' : ''">{{ emptyTitle }}</p>
                    <p v-if="emptyDescription" class="mt-1 text-sm">{{ emptyDescription }}</p>
                </slot>
            </div>
            <div v-else :class="['grid gap-3', tileGridClass]">
                <div
                    v-for="(row, index) in table.data"
                    :key="rowVnodeKey(row, index)"
                    data-testid="table-tile"
                    class="relative flex min-w-0 flex-col rounded-lg border bg-card p-3 text-sm text-card-foreground shadow-xs"
                    :class="[
                        rowLinkFor(index) || listensToRowClick ? 'cursor-pointer hover:bg-muted/50' : '',
                        rowLinkFor(index) ? ROW_LINK_FOCUS : '',
                        isRowSelected(row) ? 'ring-2 ring-primary' : '',
                        isRowBeingDragged(row) ? 'opacity-50' : '',
                        cn(row?.__class, rowClass ? rowClass(row, index) : undefined),
                    ]"
                    @click="clickRow(row, index, $event)"
                    @auxclick="middleClickRow(row, index, $event)"
                    v-bind="rowDragAttributes[index]"
                    @mousedown="noteRowDragOrigin"
                    @dragstart="startRowsDrag(row, $event)"
                    @dragend="endRowsDrag"
                >
                    <button
                        v-if="showsRowLink(row, index) && rowLinkIsButton"
                        type="button"
                        class="sr-only"
                        data-row-link
                        @click.stop="handleRowClick(index)"
                    >{{ rowLinkLabel(row, index) }}</button>
                    <a
                        v-else-if="showsRowLink(row, index)"
                        :href="rowLinkFor(index) ?? undefined"
                        :target="table.rowLinkTarget === '_blank' ? '_blank' : undefined"
                        :rel="table.rowLinkTarget === '_blank' ? 'noopener' : undefined"
                        class="sr-only"
                        data-row-link
                        @click="followRowLink(index, $event)"
                    >{{ rowLinkLabel(row, index) }}</a>

                    <div v-if="bulkActions.length > 0" class="absolute top-3 right-3 z-10 flex" @click.stop>
                        <Checkbox :model-value="isRowSelected(row)"
                                  :disabled="rowKeyOf(row) === null"
                                  :aria-label="rowSelectionLabel(row, index)"
                                  data-tile-checkbox
                                  @mousedown="preventShiftTextSelection"
                                  @click="clickRowSelection(row, $event)" :class="CHECKBOX_CLASS"/>
                    </div>

                    <slot
                        name="tile"
                        :row="row"
                        :index="index"
                        :columns="visibleColumns"
                        :actions="rowActionsFor(index)"
                        :run="runRowAction"
                        :selected="isRowSelected(row)"
                        :link="rowLinkFor(index)"
                    >
                        <div
                            v-if="tileTitleColumn()"
                            class="min-w-0 font-medium break-words"
                            :class="bulkActions.length > 0 ? 'pr-6' : ''"
                            :data-column-key="tileTitleColumn()!.key"
                            data-tile-title
                        >
                            <slot
                                :name="`cell-${tileTitleColumn()!.key}`"
                                :row="row"
                                :value="getCellValue(row, tileTitleColumn()!.key)"
                                :index="index"
                                :column="tileTitleColumn()!"
                            >
                                <EditableCell
                                    v-if="editableColumn(row, tileTitleColumn()!)"
                                    :column="editableColumn(row, tileTitleColumn()!)!"
                                    :row-key="rowKeyOf(row)!"
                                    :value="editableValue(row, tileTitleColumn()!)"
                                    :display="getCellValue(row, tileTitleColumn()!.key)"
                                    :url="table.inlineEdit!.url"
                                    @saved="cellUpdated(row, tileTitleColumn()!, $event)"
                                />
                                <Check
                                    v-else-if="tileTitleColumn()!.boolean && isTruthy(getCellValue(row, tileTitleColumn()!.key))"
                                    class="size-4 text-emerald-600"
                                    role="img"
                                    :aria-label="t('export.yes')"
                                />
                                <X
                                    v-else-if="tileTitleColumn()!.boolean"
                                    class="size-4 text-muted-foreground"
                                    role="img"
                                    :aria-label="t('export.no')"
                                />
                                <a
                                    v-else-if="columnLinkFor(index, tileTitleColumn()!.key)"
                                    :href="columnLinkFor(index, tileTitleColumn()!.key) ?? undefined"
                                    :class="COLUMN_LINK_CLASS"
                                    data-column-link
                                    @click="followColumnLink(columnLinkFor(index, tileTitleColumn()!.key)!, $event)"
                                    v-html="getCellValue(row, tileTitleColumn()!.key)"
                                ></a>
                                <span v-else v-html="getCellValue(row, tileTitleColumn()!.key)"></span>
                            </slot>
                        </div>

                        <dl v-if="tileMetaColumns.length > 0" class="mt-2 space-y-1 text-xs text-muted-foreground">
                            <div v-for="column in tileMetaColumns" :key="column.key" :class="['min-w-0 items-center gap-1', tileLineClass(column)]" :data-column-key="column.key" data-tile-meta>
                                <dt class="shrink-0">{{ column.label }}:</dt>
                                <dd class="min-w-0 truncate text-foreground">
                                    <slot
                                        :name="`cell-${column.key}`"
                                        :row="row"
                                        :value="getCellValue(row, column.key)"
                                        :index="index"
                                        :column="column"
                                    >
                                        <EditableCell
                                            v-if="editableColumn(row, column)"
                                            :column="editableColumn(row, column)!"
                                            :row-key="rowKeyOf(row)!"
                                            :value="editableValue(row, column)"
                                            :display="getCellValue(row, column.key)"
                                            :url="table.inlineEdit!.url"
                                            compact
                                            @saved="cellUpdated(row, column, $event)"
                                        />
                                        <Check
                                            v-else-if="column.boolean && isTruthy(getCellValue(row, column.key))"
                                            class="size-4 text-emerald-600"
                                            role="img"
                                            :aria-label="t('export.yes')"
                                        />
                                        <X
                                            v-else-if="column.boolean"
                                            class="size-4 text-muted-foreground"
                                            role="img"
                                            :aria-label="t('export.no')"
                                        />
                                        <a
                                            v-else-if="columnLinkFor(index, column.key)"
                                            :href="columnLinkFor(index, column.key) ?? undefined"
                                            :class="COLUMN_LINK_CLASS"
                                            data-column-link
                                            @click="followColumnLink(columnLinkFor(index, column.key)!, $event)"
                                            v-html="getCellValue(row, column.key)"
                                        ></a>
                                        <span v-else v-html="getCellValue(row, column.key)"></span>
                                    </slot>
                                </dd>
                            </div>
                        </dl>

                        <div v-if="hasActions" class="mt-auto flex flex-wrap justify-end gap-1 pt-3" data-tile-actions @click.stop>
                            <slot name="actions" :row="row" :index="index" :actions="rowActionsFor(index)" :run="runRowAction">
                                <RowActionButtons
                                    :actions="rowActionsFor(index)"
                                    :icons="rowActionIcons"
                                    :running="actionRunning"
                                    :busy="busyRowAction"
                                    icon-only
                                    @run="runRowAction"
                                />
                            </slot>
                        </div>
                    </slot>
                </div>
            </div>
        </div>

        <SpreadsheetGrid
            v-else-if="isSpreadsheet"
            :rows="table.data ?? []"
            :columns="visibleColumns"
            :row-key="rowKeyOf"
            :inline-edit="table.inlineEdit ?? null"
            :sticky-first-column="table.stickyFirstColumn === true"
            :loading="loading"
            :pending="pending"
            :sort-of="sortFor"
            :first-row-number="table.pagination?.from ?? 1"
            :row-link="rowLinkFor"
            :row-link-is-button="rowLinkIsButton"
            :row-link-target="table.rowLinkTarget"
            @sort="applySort"
            @saved="spreadsheetSaved"
            @open-row="openSpreadsheetRow"
        >
            <template #empty>
                <slot
                    name="empty"
                    :filtered="isFiltered"
                    :title="emptyTitle"
                    :description="emptyDescription"
                    :reset="resetFilters"
                >
                    <p :class="emptyDescription ? 'font-medium text-foreground' : ''">{{ emptyTitle }}</p>
                    <p v-if="emptyDescription" class="mt-1 text-sm">{{ emptyDescription }}</p>
                </slot>
            </template>
        </SpreadsheetGrid>

        <div v-else class="rounded-md border bg-card text-card-foreground" :class="loading ? 'opacity-60 transition-opacity' : ''"
             :aria-busy="loading">
            <Table>
                <TableHeader>
                    <TableRow>
                        <TableHead v-if="showsReorderHandles" :class="[tableHeadClass, 'w-px']" />
                        <TableHead v-if="bulkActions.length > 0" :class="[tableHeadClass, 'w-10']">
                            <SelectAllMenu
                                :checked="allVisibleItemsAreSelected"
                                :selected-count="selectedCount"
                                :page-count="table.data.length"
                                :total="table.pagination ? table.pagination.total : null"
                                @clear="resetRowSelection"
                                @select-page="selectCurrentPage"
                                @select-all="selectAllResults"
                            />
                        </TableHead>
                        <TableHead v-for="column in visibleColumns" :key="column.key" :class="[tableHeadClass, column.head_class, cellVisibilityClass(column)]" :data-column-key="column.key">
                            <button v-if="column.sortable" @click="applySort(column)"
                                    class="flex cursor-pointer items-center gap-1.5 hover:text-foreground pointer-coarse:min-h-10"
                                    :class="{ 'font-semibold text-foreground': sortFor(column) }"
                                    type="button">
                                {{ column.label }}
                                <ArrowUp v-if="sortFor(column) === 'asc'" class="h-4 w-4"/>
                                <ArrowDown v-else-if="sortFor(column) === 'desc'" class="h-4 w-4"/>
                                <ArrowUpDown v-else class="h-4 w-4 opacity-40"/>
                            </button>
                            <span v-else>{{ column.label }}</span>
                        </TableHead>
                        <TableHead v-if="hasActions" :class="[tableHeadClass, 'w-px text-right']" />
                    </TableRow>
                </TableHeader>
                <TableBody>
                    <TableRow v-if="pending && (!table.data || table.data.length === 0)" data-testid="table-loading">
                        <TableCell :colspan="rowColspan">
                            <div class="space-y-2" aria-busy="true">
                                <div class="h-8 w-2/3 animate-pulse rounded-md bg-muted" />
                                <div class="h-40 animate-pulse rounded-md bg-muted" />
                            </div>
                        </TableCell>
                    </TableRow>
                    <TableRow v-else-if="!table.data || table.data.length === 0" data-testid="table-empty">
                        <TableCell :colspan="rowColspan" class="text-center text-muted-foreground" data-empty-state>
                            <slot
                                name="empty"
                                :filtered="isFiltered"
                                :title="emptyTitle"
                                :description="emptyDescription"
                                :reset="resetFilters"
                            >
                                <p :class="emptyDescription ? 'font-medium text-foreground' : ''">{{ emptyTitle }}</p>
                                <p v-if="emptyDescription" class="mt-1 text-sm">{{ emptyDescription }}</p>
                            </slot>
                        </TableCell>
                    </TableRow>
                    <template v-for="(row, index) in table.data" :key="rowVnodeKey(row, index)">
                        <TableRow
                            data-testid="table-row"
                            @click="clickRow(row, index, $event)"
                            @auxclick="middleClickRow(row, index, $event)"
                            v-bind="rowDragAttributes[index]"
                            @mousedown="noteRowDragOrigin"
                            @dragstart="startRowsDrag(row, $event)"
                            @dragend="endRowsDrag"
                            @dragover="showsReorderHandles ? dragOverRow(index, $event) : undefined"
                            @drop="showsReorderHandles ? dropOnRow(index, $event) : undefined"
                            :class="[
                                (table.rowLinks && table.rowLinks[index]) || listensToRowClick ? 'cursor-pointer hover:bg-muted/50' : '',
                                rowLinkFor(index) ? ROW_LINK_FOCUS : '',
                                cn(row?.__class, rowClass ? rowClass(row, index) : undefined),
                                draggedIndex === index || isRowBeingDragged(row) ? 'opacity-50' : '',
                                overIndex === index && draggedIndex !== index ? 'border-t-2 border-t-primary' : '',
                            ]">
                            <TableCell v-if="showsReorderHandles" :class="[tableCellClass, 'w-px']" @click.stop>
                                <span
                                    draggable="true"
                                    class="inline-flex cursor-grab text-muted-foreground hover:text-foreground"
                                    data-reorder-handle
                                    @dragstart="startRowDrag(index, $event)"
                                    @dragend="endRowDrag"
                                >
                                    <GripVertical class="size-4"/>
                                </span>
                            </TableCell>
                            <TableCell v-if="bulkActions.length > 0" :class="tableCellClass" @click.stop>
                                <Checkbox :model-value="isRowSelected(row)"
                                          :disabled="rowKeyOf(row) === null"
                                          @mousedown="preventShiftTextSelection"
                                          @click="clickRowSelection(row, $event)" :class="CHECKBOX_CLASS"/>
                            </TableCell>
                            <TableCell v-for="(column, columnIndex) in visibleColumns" :key="column.key" :data-column-key="column.key"
                                       :class="[tableCellClass, column.class, cellVisibilityClass(column), columnIndex === 0 && showsRowLink(row, index) ? 'relative' : '']">
                                <button
                                    v-if="columnIndex === 0 && showsRowLink(row, index) && rowLinkIsButton"
                                    type="button"
                                    class="sr-only"
                                    data-row-link
                                    @click.stop="handleRowClick(index)"
                                >{{ rowLinkLabel(row, index) }}</button>
                                <a
                                    v-else-if="columnIndex === 0 && showsRowLink(row, index)"
                                    :href="rowLinkFor(index) ?? undefined"
                                    :target="table.rowLinkTarget === '_blank' ? '_blank' : undefined"
                                    :rel="table.rowLinkTarget === '_blank' ? 'noopener' : undefined"
                                    class="sr-only"
                                    data-row-link
                                    @click="followRowLink(index, $event)"
                                >{{ rowLinkLabel(row, index) }}</a>
                                <slot
                                    :name="`cell-${column.key}`"
                                    :row="row"
                                    :value="getCellValue(row, column.key)"
                                    :index="index"
                                    :column="column"
                                >
                                    <EditableCell
                                        v-if="editableColumn(row, column)"
                                        :column="editableColumn(row, column)!"
                                        :row-key="rowKeyOf(row)!"
                                        :value="editableValue(row, column)"
                                        :display="getCellValue(row, column.key)"
                                        :url="table.inlineEdit!.url"
                                        :compact="isCompact"
                                        @saved="cellUpdated(row, column, $event)"
                                    />
                                    <Check
                                        v-else-if="column.boolean && isTruthy(getCellValue(row, column.key))"
                                        class="size-4 text-emerald-600"
                                        role="img"
                                        :aria-label="t('export.yes')"
                                    />
                                    <X
                                        v-else-if="column.boolean"
                                        class="size-4 text-muted-foreground"
                                        role="img"
                                        :aria-label="t('export.no')"
                                    />
                                    <a
                                        v-else-if="columnLinkFor(index, column.key)"
                                        :href="columnLinkFor(index, column.key) ?? undefined"
                                        :class="COLUMN_LINK_CLASS"
                                        data-column-link
                                        @click="followColumnLink(columnLinkFor(index, column.key)!, $event)"
                                        v-html="getCellValue(row, column.key)"
                                    ></a>
                                    <span v-else v-html="getCellValue(row, column.key)"></span>
                                </slot>
                            </TableCell>
                            <TableCell v-if="hasActions" :class="[tableCellClass, 'text-right']" @click.stop>
                                <slot name="actions" :row="row" :index="index" :actions="rowActionsFor(index)" :run="runRowAction">
                                    <div class="flex justify-end gap-2">
                                        <RowActionButtons
                                            :actions="rowActionsFor(index)"
                                            :icons="rowActionIcons"
                                            :running="actionRunning"
                                            :busy="busyRowAction"
                                            :compact="isCompact"
                                            @run="runRowAction"
                                        />
                                    </div>
                                </slot>
                            </TableCell>
                        </TableRow>
                        <slot name="row-after" :row="row" :index="index" :colspan="rowColspan" :columns="visibleColumns" />
                    </template>
                </TableBody>
                <TableFooter v-if="showsTotals" data-totals>
                    <TableRow>
                        <TableCell v-if="showsReorderHandles" :class="[tableCellClass, 'w-px']" />
                        <TableCell v-if="bulkActions.length > 0" :class="tableCellClass" />
                        <TableCell v-for="(column, columnIndex) in visibleColumns" :key="column.key"
                                   :data-total-key="column.key" :class="[tableCellClass, column.class, cellVisibilityClass(column)]">
                            <slot
                                :name="`total-${column.key}`"
                                :value="totalFor(column.key)"
                                :column="column"
                                :totals="table.totals"
                            >
                                <span v-if="hasTotal(column.key)" v-html="totalFor(column.key)"></span>
                                <span v-else-if="columnIndex === 0 && table.totals?.label">{{ table.totals.label }}</span>
                            </slot>
                        </TableCell>
                        <TableCell v-if="hasActions" :class="tableCellClass" />
                    </TableRow>
                </TableFooter>
            </Table>
        </div>

        <!-- Pagination -->
        <TablePagination
            v-if="showsBottomPagination"
            class="mt-3"
            :pagination="table.pagination!"
            :per-page-options="table.perPageOptions"
            @update:per-page="handlePerPageChange"
            @navigate="navigatePage"
        />
        <DialogRoot v-model:open="choiceDialogOpen">
            <DialogPortal>
                <DialogOverlay class="fixed inset-0 z-50 bg-black/50"/>
                <DialogContent
                    v-if="choiceAction"
                    data-bulk-choice-dialog
                    class="fixed top-1/2 left-1/2 z-50 grid w-full max-w-md -translate-x-1/2 -translate-y-1/2 gap-4 rounded-lg border bg-background p-6 shadow-lg"
                >
                    <form class="grid gap-4" @submit.prevent="submitChoice">
                        <div class="grid gap-1.5">
                            <DialogTitle class="text-lg font-semibold">{{ choiceDialogTitle(choiceAction) }}</DialogTitle>
                            <DialogDescription v-if="choiceAction.confirmText" class="text-sm text-muted-foreground">
                                {{ choiceAction.confirmText }}
                            </DialogDescription>
                        </div>
                        <label class="grid gap-1.5 text-sm font-medium">
                            <span>{{ choiceAction.choicesLabel || choiceAction.label }}</span>
                            <select
                                v-model="chosenValue"
                                name="choice"
                                required
                                class="h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm pointer-coarse:h-10 shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 dark:bg-input/30"
                            >
                                <option value="" disabled>{{ t('vue-table-builder::table.bulk_actions.choose') }}</option>
                                <option v-for="choice in choiceAction.choices" :key="choice.value" :value="choice.value">
                                    {{ choice.label }}
                                </option>
                            </select>
                        </label>
                        <div class="flex justify-end gap-2">
                            <Button type="button" variant="outline" class="pointer-coarse:h-10" @click="choiceDialogOpen = false">
                                {{ choiceAction.cancelButton || t('vue-table-builder::table.bulk_actions.cancel') }}
                            </Button>
                            <Button type="submit" class="pointer-coarse:h-10" :disabled="!chosenValue">
                                {{ choiceAction.confirmButton || t('vue-table-builder::table.bulk_actions.apply') }}
                            </Button>
                        </div>
                    </form>
                </DialogContent>
            </DialogPortal>
        </DialogRoot>
        <DialogRoot v-model:open="confirmDialogOpen">
            <DialogPortal>
                <DialogOverlay class="fixed inset-0 z-50 bg-black/50"/>
                <DialogContent
                    v-if="pendingConfirmation"
                    data-confirm-dialog
                    class="fixed top-1/2 left-1/2 z-50 grid w-full max-w-md -translate-x-1/2 -translate-y-1/2 gap-4 rounded-lg border bg-background p-6 shadow-lg"
                >
                    <div class="grid gap-1.5">
                        <DialogTitle class="text-lg font-semibold">{{ pendingConfirmation.message }}</DialogTitle>
                        <DialogDescription v-if="pendingConfirmation.details?.text" class="text-sm text-muted-foreground">
                            {{ pendingConfirmation.details.text }}
                        </DialogDescription>
                    </div>
                    <div class="flex justify-end gap-2">
                        <Button type="button" variant="outline" class="pointer-coarse:h-10" data-confirm-cancel @click="answerConfirmation(false)">
                            {{ pendingConfirmation.details?.cancelButton || t('vue-table-builder::table.bulk_actions.cancel') }}
                        </Button>
                        <Button type="button" class="pointer-coarse:h-10" data-confirm-accept @click="answerConfirmation(true)">
                            {{ pendingConfirmation.details?.confirmButton || t('vue-table-builder::table.bulk_actions.apply') }}
                        </Button>
                    </div>
                </DialogContent>
            </DialogPortal>
        </DialogRoot>
    </div>
</template>
