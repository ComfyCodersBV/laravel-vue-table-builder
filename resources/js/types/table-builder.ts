export type Breakpoint = 'sm' | 'md' | 'lg' | 'xl'

export interface Column {
    key: string
    label: string
    can_be_hidden: boolean
    hidden: boolean
    sortable: boolean
    sorted: 'asc' | 'desc' | false
    highlight: boolean
    class: string
    head_class?: string
    hide_below?: Breakpoint | null
    alignment: string
    clickable: boolean
    boolean: boolean
    editable?: CellEditor | null
}

export type CellEditorType = 'text' | 'select' | 'number' | 'checkbox' | 'toggle'

export interface CellEditorOption {
    value: string
    label: string
}

export interface CellEditor {
    type: CellEditorType
    options: CellEditorOption[]
    decimals: number
    min: number | null
    max: number | null
    step: number | null
    placeholder: string | null
    nullable?: boolean
}

export interface InlineEditConfig {
    url: string
    batchUrl?: string | null
    batchLimit?: number
}

export interface CellUpdate {
    key: string | number
    column: string
    value: unknown
    display: unknown
    row: any
}

export interface PaginationLink {
    url: string | null
    label: string
    active: boolean
}

export interface PaginationData {
    current_page: number
    from: number | null
    to: number | null
    total: number
    per_page: number
    last_page: number
    links: PaginationLink[]
    first_page_url: string | null
    last_page_url: string | null
    next_page_url: string | null
    prev_page_url: string | null
}

export interface DateRangePreset {
    key: string
    label: string
}

export interface SelectFilterPreset {
    label: string
    values: string[]
}

export interface FilterSegment {
    id: string
    label: string
    active: boolean
    description?: string
}

export interface FilterPresetPill extends FilterSegment {
    filterKey: string
    values: string[]
}

export interface FilterOption {
    value: string
    label: string
}

export interface Filter {
    key: string
    label: string
    options: Record<string, string>
    optionList?: FilterOption[]
    value?: string | null
    type: 'select' | 'text' | 'date' | 'date_range' | 'number'
    presets?: DateRangePreset[] | SelectFilterPreset[]
    multiple?: boolean
    pinned?: boolean
    toggle?: boolean
    defaultValue?: string
}

export interface SearchInput {
    key: string
    label: string
    value?: string | null
}

export type SearchSyntaxKeyType = 'select' | 'toggle' | 'text' | 'number' | 'date'

export interface SearchSyntaxKey {
    key: string
    label: string
    type: SearchSyntaxKeyType
    options: FilterOption[]
}

export interface SearchSyntaxNotice {
    token: string
    message: string
}

export interface SearchSyntax {
    keys: SearchSyntaxKey[]
    notices: SearchSyntaxNotice[]
}

export interface BulkAction {
    key: string
    label: string
    url: string
    confirm: boolean | string
    confirmText: string
    confirmButton: string
    cancelButton: string
    requirePassword: boolean | string
    choices?: BulkActionChoice[]
    choicesLabel?: string
    button?: boolean
    icon?: string | null
}

export interface SelectionNoun {
    singular: string
    plural: string
}

export interface SelectionPreset {
    key: string
    label: string
    icon?: string | null
}

export interface BulkActionChoice {
    value: string
    label: string
}

export interface ConfirmDetails {
    text: string | null
    confirmButton: string | null
    cancelButton: string | null
}

export type RowActionMethod = 'get' | 'post' | 'put' | 'patch' | 'delete'

export type RowActionVariant = 'default' | 'success' | 'destructive' | 'outline' | 'secondary' | 'ghost' | 'link'

export interface RowActionVisit {
    replace?: boolean
    preserveState?: boolean
    preserveScroll?: boolean
    only?: string[]
}

export interface RowAction {
    key: string
    label: string
    url: string
    method: RowActionMethod
    confirm: string | null
    variant: RowActionVariant
    disabled: boolean
    disabledReason: string | null
    download?: boolean | string
    newTab?: boolean
    visit?: RowActionVisit
    icon?: string
    iconOnly?: boolean
    rowKey?: string | number
}

export interface EmptyState {
    title?: string | null
    description?: string | null
    filteredTitle?: string | null
    filteredDescription?: string | null
}

export interface ReorderConfig {
    column: string
    key: string
    url: string | null
}

export interface QueryKeys {
    sort: string
    filter: string
    page: string
    perPage: string
    columns: string
    layout?: string
}

export interface Totals {
    label: string | null
    values: Record<string, string | number | null>
}

export interface ExportConfig {
    label: string
    url: string | null
}

export type TableLayout = 'table' | 'grid' | 'spreadsheet'

export interface TableData {
    schemaVersion?: string
    name?: string
    data: any[]
    columns: Column[]
    pagination?: PaginationData
    filters: Filter[]
    searchInputs: Record<string, SearchInput>
    searchPlacement?: 'inline' | 'above'
    searchSyntax?: SearchSyntax | null
    perPageOptions: number[]
    hidesPaginationOnSinglePage?: boolean
    defaultSort: string
    bulkActions: BulkAction[]
    bulkActionsAlwaysVisible?: boolean
    selectionNoun?: SelectionNoun | null
    selectionPresets?: SelectionPreset[]
    rowLinks: (string | null)[]
    rowLinkType: 'modal' | 'link' | 'href' | ''
    rowLinkTarget: '_self' | '_blank'
    rowLinkMethod?: 'get' | 'post' | 'put' | 'patch' | 'delete'
    columnLinks?: Record<string, string>[]
    cellClass?: string
    headClass?: string
    density?: 'normal' | 'compact'
    rowActions?: RowAction[][]
    emptyState?: EmptyState
    rowKey?: string
    reorder?: ReorderConfig | null
    inlineEdit?: InlineEditConfig | null
    queryKeys?: QueryKeys
    totals?: Totals | null
    export?: ExportConfig | null
    columnToggle?: boolean
    layout?: TableLayout
    defaultLayout?: TableLayout
    layoutToggle?: boolean
    layouts?: TableLayout[]
    gridBelow?: Breakpoint | null
    stickyFirstColumn?: boolean
    poll?: number
}