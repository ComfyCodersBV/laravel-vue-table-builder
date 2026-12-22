# TypeScript Types

All types are exported from `@/types/table-builder`.

```ts
import type {
    TableData,
    Column,
    PaginationData,
    PaginationLink,
    Filter,
    SearchInput,
    SearchSyntax,
    SearchSyntaxKey,
    SearchSyntaxNotice,
    BulkAction,
    SelectionPreset,
    RowAction,
    EmptyState,
    ReorderConfig,
    InlineEditConfig,
    CellEditor,
    CellEditorOption,
    CellEditorType,
    CellUpdate,
    QueryKeys,
    Totals,
    ExportConfig,
    DateRangePreset,
    SelectFilterPreset,
    FilterOption,
    TableLayout,
} from '@/types/table-builder'
```

## `TableData`

The top-level prop type for `<TableBuilder>`. Matches the array returned by `TableBuilder::toArray()`.

```ts
interface TableData {
    data: any[]                         // each row carries its raw row key as __key, __selectionPresets when it matches a preset and __editable with the raw values of the cells it may edit
    columns: Column[]
    pagination?: PaginationData
    filters: Filter[]
    searchInputs: Record<string, SearchInput>
    searchPlacement?: 'inline' | 'above' // 'above' puts the global search on its own row first
    searchSyntax?: SearchSyntax | null   // the searchable keys and notices of power search, null without it
    perPageOptions: number[]
    hidesPaginationOnSinglePage?: boolean
    defaultSort: string
    bulkActions: BulkAction[]
    bulkActionsAlwaysVisible?: boolean  // true shows the bulk actions bar without a selection
    selectionNoun?: SelectionNoun | null // names the rows in the count of the bar
    selectionPresets?: SelectionPreset[] // buttons on the bar that select the matching rows of the page
    rowLinks: (string | null)[]          // per row; in the spreadsheet the row number links here
    rowLinkType: 'modal' | 'link' | 'href' | ''
    rowLinkTarget: '_self' | '_blank'
    rowLinkMethod?: 'get' | 'post' | 'put' | 'patch' | 'delete' // a non-get row link is sent with router.visit
    columnLinks?: Record<string, string>[] // per row, column key to the url its cell links to
    cellClass?: string
    headClass?: string
    density?: 'normal' | 'compact'      // 'compact' renders smaller cells, headers and row action buttons
    rowActions?: RowAction[][]          // one list per row
    emptyState?: EmptyState
    rowKey?: string                     // the field that identifies a row, 'id' when missing
    reorder?: ReorderConfig | null
    inlineEdit?: InlineEditConfig | null // the signed url cell editors post to, null when no cell can be edited
    queryKeys?: QueryKeys
    totals?: Totals | null
    export?: ExportConfig | null
    columnToggle?: boolean              // false hides the "Columns" menu
    layout?: TableLayout                // the layout to render now
    defaultLayout?: TableLayout         // the layout of the table class
    layoutToggle?: boolean              // true shows the layout switch
    layouts?: TableLayout[]             // the layouts of the switch, ['table', 'grid'] when missing
    gridBelow?: Breakpoint | null       // tiles below this breakpoint, the table from it
    stickyFirstColumn?: boolean         // the spreadsheet keeps its first column in view, next to the row numbers
    poll?: number                       // seconds between reloads, only with ->poll()
}

interface RowAction {
    key: string
    label: string
    url: string
    method: 'get' | 'post' | 'put' | 'patch' | 'delete'
    confirm: string | null              // already resolved for this row
    variant: 'default' | 'success' | 'destructive' | 'outline' | 'secondary' | 'ghost' | 'link'
    disabled: boolean
    disabledReason: string | null
    download?: boolean | string         // only on download actions
    newTab?: boolean                    // only on actions that open in a new tab
    visit?: RowActionVisit              // only on actions with visit options
    icon?: string                       // only on actions with an icon
    iconOnly?: boolean                  // only when the action renders as an icon-only button
    rowKey?: string | number            // the row key of its row, the same value as row.__key
}

interface RowActionVisit {
    replace?: boolean
    preserveState?: boolean
    preserveScroll?: boolean
    only?: string[]
}

type TableLayout = 'table' | 'grid' | 'spreadsheet'

interface Totals {
    label: string | null
    values: Record<string, string | number | null>
}

interface ExportConfig {
    label: string
    url: string | null
}

interface DateRangePreset {
    key: string
    label: string
}

interface SelectFilterPreset {
    label: string
    values: string[]   // option values as strings, the filter is set to exactly these
}

interface EmptyState {
    title?: string | null
    description?: string | null
    filteredTitle?: string | null
    filteredDescription?: string | null
}

interface ReorderConfig {
    column: string
    key: string           // the row property sent as id
    url: string | null
}

interface QueryKeys {
    sort: string
    filter: string
    page: string
    perPage: string
    columns: string
    layout?: string
}
```

## `Column`

```ts
interface Column {
    key: string
    label: string
    can_be_hidden: boolean
    hidden: boolean
    sortable: boolean
    sorted: 'asc' | 'desc' | false
    highlight: boolean
    class: string                       // body and totals cells
    head_class?: string                 // header cell
    hide_below?: Breakpoint | null      // hidden below this breakpoint
    alignment: string
    clickable: boolean
    boolean: boolean
    editable?: CellEditor | null        // the editor of an editable column, see Inline Editing
}

type Breakpoint = 'sm' | 'md' | 'lg' | 'xl'

type CellEditorType = 'text' | 'select' | 'number' | 'checkbox' | 'toggle'

interface CellEditor {
    type: CellEditorType
    options: CellEditorOption[]         // only filled for a select, in the order of the Table class
    decimals: number
    min: number | null
    max: number | null
    step: number | null
    placeholder: string | null
    nullable?: boolean                  // false for a checkbox, a toggle or a required editor
}

interface CellEditorOption {
    value: string                       // the option key as a string
    label: string
}

interface InlineEditConfig {
    url: string
    batchUrl?: string | null            // the signed url of table.update-cells, used by the spreadsheet
    batchLimit?: number                 // the most changes one batch may hold
}

interface CellUpdate {                  // the payload of the cell-updated event
    key: string | number
    column: string
    value: unknown
    display: unknown
    row: any
}
```

## `PaginationData`

Present when the resource was paginated. Absent when using `noPagination()` or a plain collection.

```ts
interface PaginationData {
    current_page: number
    from: number | null                 // also the first row number of the spreadsheet, 1 when null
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

interface PaginationLink {
    url: string | null
    label: string
    active: boolean
}
```

## `Filter`

```ts
interface Filter {
    key: string
    label: string
    options: Record<string, string>   // { value: 'Label' }
    optionList?: FilterOption[]   // the same options in the order you gave them; rendered in preference to options
    value?: string | null
    type: 'select' | 'text' | 'date' | 'date_range' | 'number'   // a date_range value is 'from..to', a number value 'min..max'
    multiple?: boolean   // a select filter with checkboxes; its value is comma separated, such as 'open,in_progress'
    presets?: DateRangePreset[] | SelectFilterPreset[]   // DateRangePreset on a date_range filter, SelectFilterPreset on a multiple select filter
    pinned?: boolean   // rendered in the toolbar instead of the filter dropdown
    toggle?: boolean   // a select filter rendered as a segmented group at the start of the toolbar, one option always active
    defaultValue?: string   // on a toggle filter: choosing this option removes the filter from the query string
}
```

## `FilterOption`

```ts
interface FilterOption {
    value: string
    label: string
}
```

## `SearchInput`

```ts
interface SearchInput {
    key: string
    label: string
    value?: string | null
}
```

## `SearchSyntax`

Sent with `withGlobalSearch(syntax: true)`, see [Power Search](power-search.md).

```ts
type SearchSyntaxKeyType = 'select' | 'toggle' | 'text' | 'number' | 'date'

interface SearchSyntaxKey {
    key: string                 // the searchKey of the filter, typed as key:value
    label: string
    type: SearchSyntaxKeyType   // a callback filter without options is 'text'
    options: FilterOption[]     // the options of a select, toggle or callback filter, without the "no filter" option
}

interface SearchSyntaxNotice {
    token: string               // the ignored token as typed
    message: string             // translated, with a suggestion when one is near
}

interface SearchSyntax {
    keys: SearchSyntaxKey[]
    notices: SearchSyntaxNotice[]
}
```

## `BulkAction`

```ts
interface BulkAction {
    key: string
    label: string
    url: string              // signed POST URL
    confirm: boolean | string
    confirmText: string
    confirmButton: string
    cancelButton: string
    requirePassword: boolean | string
    choices?: BulkActionChoice[]
    choicesLabel?: string
    button?: boolean         // true shows the action as a button on the bar
    icon?: string | null     // resolved like a row action icon
}

interface SelectionNoun {
    singular: string         // "1 message selected"
    plural: string           // "2 messages selected"
}

interface SelectionPreset {
    key: string              // listed in __selectionPresets of every row it matches
    label: string
    icon?: string | null     // resolved like a row action icon
}

interface BulkActionChoice {
    value: string
    label: string
}

interface ConfirmDetails {
    text: string | null          // confirmText of a bulk action
    confirmButton: string | null
    cancelButton: string | null
}
```

## Transport Types

Exported from `@/composables` for the `http` transport. See [HTTP Transport](http-transport.md).

```ts
import type {
    TableAdapter,
    TableFetcher,
    TableHistory,
    TableQuery,
    TableResponse,
    TableTransport,
} from '@/composables'

type TableTransport = 'inertia' | 'http'

type TableHistory = 'replace' | 'push'   // how the inertia transport updates the browser history

interface TableQuery {
    sort: string | null
    filters: Record<string, string>
    search: string
    page: number
    perPage: number | null
}

interface TableResponse {
    data: any[]
    pagination?: PaginationData | null
}

type TableFetcher = (query: TableQuery, source: string) => Promise<unknown>

type TableAdapter = (payload: any) => TableResponse
```

## Usage in Vue Pages

```vue
<script setup lang="ts">
import type { TableData } from '@/types/table-builder'

defineProps<{
    table: TableData
}>()
</script>
```

## Typing Table Data from Inertia

When using `usePage()` to access Inertia shared props:

```ts
import { usePage } from '@inertiajs/vue3'
import type { TableData } from '@/types/table-builder'

const page = usePage<{ table: TableData }>()
const table = page.props.table
```
