# Vue Component

## Import

```vue

<script setup lang="ts">
    import {TableBuilder} from '@/components'
    import type {TableData} from '@/types/table-builder'

    defineProps<{ table: TableData }>()
</script>

<template>
    <TableBuilder :table="table"/>
</template>
```

The component is exported from the package's `resources/js/components/` directory, which is aliased via `@`.

## Props

| Prop    | Type        | Required | Description                                                                                                                                                                                                                                                                          |
|---------|-------------|----------|--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| `table` | `TableData` | Yes      | The serialized table data from the PHP `TableBuilder`                                                                                                                                                                                                                                |
| `name`  | `string`    | No       | Overrides the table name used to namespace query params (`{name}_page`, `{name}_perPage`). Usually unnecessary: the name is read from the serialized `table` payload (derived from the table class), so it only needs setting for inline tables where you called `->name()` manually |
| `only`  | `string[]`  | No       | Inertia prop name(s) to reload on pagination/per-page changes, enables partial reloads so only this table's data is fetched                                                                                                                                                          |
| `paginationPosition` | `'top'\|'bottom'\|'both'` | No | Where the pagination controls render. Defaults to `bottom`; `top` puts a compact version next to the column selector                                                                                                                             |
| `transport` | `'inertia'\|'http'` | No | How the table fetches its rows. Defaults to `inertia`. See [HTTP Transport](http-transport.md)                                                                                                                                                                       |
| `history` | `'replace'\|'push'` | No | How a sort, filter, search, page or per-page change of the `inertia` transport updates the browser history. Defaults to `replace`: the url changes without a new history entry, so Back leaves the page. `push` adds an entry per change. See [User Interactions](#user-interactions) |
| `source` | `string`   | No       | Url the `http` transport fetches from. Required with `transport="http"`                                                                                                                                                                                                             |
| `fetcher` | `TableFetcher` | No  | Replaces the built-in request of the `http` transport                                                                                                                                                                                                                               |
| `adapter` | `TableAdapter` | No  | Maps a non-standard response body onto `{data, pagination}`                                                                                                                                                                                                                         |
| `reorderable` | `boolean` | No   | Adds a drag handle in front of every row. See [Reordering](reordering.md)                                                                                                                                                                                                  |
| `draggableRows` | `boolean` | No | Makes every row and tile draggable, so it can be dropped on a target outside the table, such as a folder list. Defaults to `false`. Ignored while the reorder handles show. See [Dragging Rows Out of the Table](#dragging-rows-out-of-the-table) |
| `rowClass` | `(row, index) => string \| string[] \| Record<string, boolean>` | No | Extra classes per row, for status colours and similar. Merged with the classes of `$table->rowClass()`, the prop last so it wins a conflicting Tailwind class. See [Row classes](#row-classes)                                       |
| `emptyState` | `EmptyState` | No | Texts for an empty table, overriding the ones from the Table class. See [Empty State](empty-state.md)                                                                                                                                                              |
| `gridClass` | `string` | No | Tailwind grid column classes of the [grid layout](grid-layout.md#grid-columns). Defaults to `grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6`, and to `grid-cols-1 sm:grid-cols-2` for the tiles of `gridBelow` |
| `rowActionIcons` | `Record<string, Component>` | No | Icon components per icon name for the row actions of this table, over the ones from `registerRowActionIcons()`. See [Row Actions](row-actions.md#icons) |
| `confirm` | `(message, details?) => boolean \| Promise<boolean>` | No | Asks the confirmation of a row or bulk action. Defaults to the handler registered with `registerConfirmHandler()`, then the component's own dialog (never `window.confirm()`). A row action passes its text as resolved for that row, so a `confirm` closure in PHP can name the row. A bulk action passes `details` with its `text`, `confirmButton` and `cancelButton`. See [Row Actions](row-actions.md) and [Bulk Actions](bulk-actions.md)                                                                                                                                       |

## Features Rendered

The component renders all of the following automatically based on what the PHP builder provides:

| Feature                             | Rendered when                             |
|-------------------------------------|-------------------------------------------|
| Column headers with sort indicators | columns exist                             |
| Column visibility dropdown          | any column has `can_be_hidden: true` and `columnToggle` is not `false` |
| Filter dropdowns                    | a filter is not pinned and not a toggle   |
| Segmented groups in the toolbar     | a filter has `toggle: true`, or a `multiple` select filter has presets |
| Filters in the toolbar              | a filter has `pinned: true`               |
| Search inputs                       | searchInputs map is non-empty             |
| Search syntax help, suggestions and notices | `searchSyntax` is set, see [Power Search](power-search.md) |
| Pagination controls                 | `pagination` has results, and more than one page when single pages are hidden |
| Per-page selector                   | `perPageOptions` has more than one option |
| Bulk action toolbar                 | `bulkActions` array is non-empty and a row is selected, or `bulkActionsAlwaysVisible` is `true` |
| Bulk action buttons on the toolbar  | a bulk action has `button: true`, from the `md` breakpoint up and not on a touch screen |
| Selection preset buttons            | `selectionPresets` is non-empty and the toolbar is shown |
| Row checkboxes                      | bulk actions present                      |
| Clickable rows                      | `rowLinks` array is non-empty, or a `row-click` listener is bound |
| Keyboard row link in the first cell | the row has a `rowLinks` entry and its first cell has no link of its own; a button for a modal or a non-get `rowLinkMethod` |
| Cell link                           | the row has a `columnLinks` entry for the column, see [Linking a Cell](columns.md#linking-a-cell) |
| Cell editor                         | `inlineEdit.url` is set, the column has `editable` and the row lists the column in `__editable`, see [Inline Editing](inline-editing.md). The spreadsheet needs `inlineEdit.batchUrl` instead |
| Drag handles                        | `reorderable` is set                      |
| Draggable rows and tiles            | `draggableRows` is set and no reorder handles show |
| Totals footer                       | `totals` is set and the table has rows    |
| Export button                       | `export.url` is set                       |
| Reset button                        | any filter/search/sort is active          |
| Tiles instead of rows               | `layout` is `grid`, see [Grid Layout](grid-layout.md) |
| Tiles on small screens              | the screen is narrower than `gridBelow`, see [Tiles on Small Screens](grid-layout.md#tiles-on-small-screens) |
| Spreadsheet grid                    | `layout` is `spreadsheet`, see [Spreadsheet Layout](spreadsheet-layout.md) |
| Row numbers in the spreadsheet, linked | the spreadsheet shows; a number is a link when the row has a `rowLinks` entry, see [Row Numbers and Row Links](spreadsheet-layout.md#row-numbers-and-row-links) |
| Column hidden on small screens      | the screen is narrower than its `hide_below`, see [Columns](columns.md#hiding-a-column-on-small-screens) |
| Layout switch                       | `layoutToggle` is `true`, with a button per entry of `layouts` |
| Sort select                         | the grid layout shows and a column is sortable |

## User Interactions

With the default `inertia` transport every interaction makes an Inertia visit with `preserveState: true` and
`preserveScroll: true` so the page does not fully reload. The visit replaces the current history entry (`replace: true`),
so a refresh, a shared link and the Back button after opening a detail page land on the same table state, and browsing
pages or typing a search does not fill the history. Pass `history="push"` to add a history entry per change instead. With the `http` transport the same interactions change the
in-memory query and refetch from `source` instead; the url is left alone. See [HTTP Transport](http-transport.md).

| Interaction                   | Query Param Changed                 |
|-------------------------------|-------------------------------------|
| Click sortable column header  | `sort=column` or `sort=-column`     |
| Toggle column visibility      | `columns[]=key` list                |
| Change filter dropdown        | `filter[key]=value`                 |
| Tick a multiple filter option | `filter[key]=a,b` (removed when none is ticked) |
| Only, or clear all, in a multiple filter | `filter[key]=a`, or removed |
| Click a filter preset segment | `filter[key]=a,b`, the values of the preset (removed when the segment was active) |
| Click a toggle filter segment | `filter[key]=a`, the value of the segment |
| Type in search input          | `filter[key]=term` (debounced)      |
| Change page                   | `{name}_page=N` (or `page=N`)       |
| Change per-page               | `{name}_perPage=N` (or `perPage=N`) |
| Select rows + run bulk action | POST to signed URL                  |
| Shift-click a row checkbox    | none: selects or unselects the range since the last clicked row |
| Pick a sort in the grid       | `sort=column` or `sort=-column`     |
| Switch the layout             | `{name}_layout=grid` or `spreadsheet` (replaced, not pushed; removed for the default layout) |
| Edit, paste or empty cells in the spreadsheet | POST to the signed `inlineEdit.batchUrl`, see [Spreadsheet Layout](spreadsheet-layout.md) |

## Search Debounce

Search inputs are debounced to avoid firing on every keystroke. The default is 350ms. Change it globally:

```php
TableBuilder::defaultSearchDebounce(500); // ms
```

## Dark Mode

The component respects the `dark` class on the `<html>` element and uses Tailwind's dark mode utilities throughout.

## Customizing Appearance

### Density

`density('compact')` renders the cells with `px-3 py-1.5` and the headers with `h-9 px-3` instead of `p-4` and
`h-12 px-4`, and the row action buttons with `size-7` (icon-only) or `h-7` instead of `size-8` or `h-8`, so more rows
fit on the screen. On a coarse pointer the row action buttons keep their touch size. Set it for every table of the app
in a service provider; a table's own `density()` still wins:

```php
TableBuilder::defaultDensity('compact');

$table->density('normal');
```

The payload carries `density` (`normal` by default), and an unknown density throws an `InvalidArgumentException`. The
global cell/header classes below and the column classes still win over the density padding. The density only affects
the table layout: the tiles of the [grid layout](grid-layout.md) keep their padding, and so do
the loading and empty state rows.

Requires `tranquil-tools/laravel-table-builder` 1.11.

### Global cell/header classes

```php
$table->class(cell: 'py-3 text-sm', head: 'bg-muted font-semibold');
```

### Per-column classes

```php
->column('id', 'ID', classes: 'w-16 tabular-nums')
->column('id', 'ID', classes: ['w-16' => true, 'hidden' => $compact])
```

The resolved classes arrive in the `class` key of the column payload and apply to the body and totals cells.
`headerClasses` gives the header cell its own classes (`head_class`), and `hideBelow: 'md'` hides the whole column
below a breakpoint, see [Columns](columns.md#hiding-a-column-on-small-screens).

### Touch screens

On a coarse pointer the buttons, inputs, menu items and checkbox hit areas of the table grow to at least 40px. See
[Installation](installation.md#touch-screens).

### CSS Variables

The package uses shadcn/ui-style CSS variables and no fixed colours. The table and its empty state sit on `--card`,
inputs and selects are transparent (`--background` in dark mode), and the bulk action bar on `--muted`, so a page
background that differs from the card colour still shows the table as a card. Override in your `app.css`:

```css
:root {
    --background: 0 0% 100%;
    --foreground: 222.2 84% 4.9%;
    /* ... */
}
```

### Button shape

Buttons, including the pagination buttons, round their corners with the CSS variable `--button-radius`, and fall
back to the theme's `--radius-md` when it is not set. Without `--radius-md` they use `calc(var(--radius) - 2px)`,
and `0.375rem` when `--radius` is missing too. Set it in your stylesheet to match the buttons of your
application, for example pill buttons:

```css
:root {
    --button-radius: 9999px;
}
```

`laravel-vue-form-builder` reads the same variable, so tables and forms stay alike.

### Row classes

Style rows from the table class with `rowClass()`. The callback gets the original row (the model, not the formatted
array) and returns a string, a list of classes or a `class => bool` array:

```php
$table->rowClass(fn (Message $message): array => [
    'font-semibold' => ! $message->is_seen,
    'text-muted-foreground' => $message->is_archived,
]);
```

The result travels as `__class` on each row, only for rows with a class and only when `rowClass()` is set. A row that
already has a `__class` value throws a `LogicException`; alias that column in the query. The component merges it
with the `rowClass` prop through `tailwind-merge`, prop last.

## Auto-refresh

`$table->poll(30)` sends `poll: 30`, and the component reloads the rows every 30 seconds: with the `inertia`
transport through `router.reload()`, with the `http` transport by a silent refetch of the current query. Sorting, search, filters, the page and the selection stay as they are.

It pauses while rows are selected, while a confirmation or choice dialog is open, while an action or request runs
and while the tab is hidden. A tick missed while the tab was hidden runs as soon as it is visible again. Unmounting
stops the timer. Without `poll()` the payload has no `poll` key and nothing is scheduled.

With the `inertia` transport, always pass `only` with the name of the table prop:

```vue
<TableBuilder :table="messages" :only="['messages']" />
```

Without it every tick reloads all props of the page, shared props included, and the component warns once in
development.

## Translations

The component reads its texts from the shared Inertia prop `vue_table_builder_table_translations`. `useTranslations` is
exported from the package entry `resources/js/index.ts`, here aliased as `@table-builder`:

```ts
import {useTranslations} from '@table-builder'

const {t} = useTranslations('vue_mailbox_translations', {group: 'mailbox'})

t('mailbox::mailbox.compose.title')
t('compose.title')
```

Share the bundle from your own service provider, for the current locale:

```php
Inertia::share('vue_mailbox_translations', fn () => trans('mailbox::mailbox'));
```

A `vendor::` prefix is always stripped. `group` strips the file name the bundle was shared from; it defaults to
`table` for the table builder's own bundle and to nothing for any other.

`t()` returns the last segment of a key without a translation. `has(key)` tells whether a key has a translation, to
fall back to another text instead:

```ts
const {t, has} = useTranslations()

const label = has('spreadsheet.open_row') ? t('spreadsheet.open_row', {number: 3}) : `${t('row')} 3`
```

## Slots

| Slot          | Scope                          | Renders                                                    |
|---------------|--------------------------------|------------------------------------------------------------|
| `cell-{key}`  | `row`, `value`, `index`, `column` | Replaces the cell body of the column named `{key}`      |
| `actions`     | `row`, `index`, `actions`, `run` | A trailing column on every row, right aligned; clicks do not follow the row link. Replaces the buttons of [Row Actions](row-actions.md); `run` ignores clicks while another row action runs |
| `empty`       | `filtered`, `title`, `description`, `reset` | The content of the row shown when there are no rows. See [Empty State](empty-state.md) |
| `toolbar`     | -                              | Controls next to the column selector above the table        |
| `row-after`   | `row`, `index`, `columns`, `colspan` | Extra rows under each row. See [Nested Rows](#nested-rows) |
| `tile`        | `row`, `index`, `columns`, `actions`, `run`, `selected`, `link` | The content of a tile in the grid layout. See [Grid Layout](grid-layout.md#your-own-tile) |
| `total-{key}` | `value`, `column`, `totals`    | Replaces the total of the column named `{key}` in the footer. See [Totals](totals.md) |

```vue

<TableBuilder :table="table">
    <template #cell-status="{value}">
        <Badge :variant="value === 'active' ? 'default' : 'secondary'">{{ value }}</Badge>
    </template>

    <template #actions="{row}">
        <Button size="sm" @click="edit(row)">Edit</Button>
    </template>

    <template #toolbar>
        <Button variant="outline" @click="openSettings">Settings</Button>
    </template>
</TableBuilder>
```

Without a `cell-{key}` slot the value is rendered with `v-html`. The PHP builder escapes string
values before they are serialized, so that is safe for tables driven by the builder. It is not safe
for rows fetched from an API with the `http` transport: escape those yourself, or render them
through a `cell-{key}` slot.

## Events

| Event       | Payload                  | Fired when                                                                 |
|-------------|--------------------------|----------------------------------------------------------------------------|
| `reorder`   | `{from, to, row}`        | A row is dropped on another row of a `reorderable` table                   |
| `row-click` | `{row, index, key, event}` | A row without a row link is clicked; `key` is the row's [row key](bulk-actions.md#row-key) value |
| `row-drag-start` | `{keys, rows, event}` | A row of a `draggableRows` table starts being dragged; `keys` are the dragged [row keys](bulk-actions.md#row-key), `rows` the matching rows of the current page |
| `row-drag-end` | `{keys, event}` | That drag ends, dropped or not. Not guaranteed, see [Dragging Rows Out of the Table](#dragging-rows-out-of-the-table) |
| `cell-updated` | `{key, column, value, display, row}` | The server stored a change made in a cell editor; `value` is the stored raw value, `display` the rendered one. See [Inline Editing](inline-editing.md) |

### Reordering Rows

`reorderable()` in the Table class, or the `reorderable` prop, puts a drag handle in front of every
row and emits `reorder` with `{from, to, row}` after a drop. See [Reordering](reordering.md) for
storing the order on the server, how ties are broken and handling the event yourself.

### Clicking Rows

A row with a row link from the PHP builder follows that link, and its first cell holds a visually hidden link that
Tab and Enter reach (see [Row Links](row-links.md#keyboard-and-screen-readers)). Every other row emits `row-click`,
and gets the pointer cursor as soon as a listener is bound, so an `http` table can open a record without a
server-side row link. Clicks on the drag handle, the selection checkbox, the `actions` slot, columns marked
`clickable: false` and buttons, links or inputs inside a cell never reach it. In the spreadsheet layout only the row
number follows the row link, and `row-click` is not emitted.

```vue

<TableBuilder :table="table" @row-click="({row}) => open(row)"/>
```

### Dragging Rows Out of the Table

The `draggableRows` prop makes every row, and every tile of the grid layout, draggable with the
browser's native drag and drop, so a page can drop it on something outside the table, such as a
folder list. The table itself does not accept the drop.

- A row that is not selected drags only itself.
- A selected row drags the selected rows of the current page, in the order of the page, so `keys`
  and `rows` always match. Selected rows on other pages stay behind, and with "all results"
  selected the drag carries the keys of the current page.
- A row without a [row key](bulk-actions.md#row-key) is not draggable.

The keys travel in the `dataTransfer` under `TABLE_BUILDER_ROWS_MIME`
(`application/x-table-builder-rows`) as a JSON array, with `effectAllowed` set to `move`. The
component also emits `row-drag-start` with `{keys, rows, event}` and `row-drag-end` with
`{keys, event}`, and dims the dragged rows on the current page while the drag lasts.

Do not rely on `row-drag-end`. Browsers fire no `dragend` when the dragged row leaves the page,
for example because the drop moved it and the table reloaded. The component clears the dimming as
soon as the rows of the page change (a poll that returns the same rows keeps it), and a drag that
ends after that emits no `row-drag-end`. Act on the
drop itself instead.

A drop target reads the payload with the exported helpers. `carriesDraggedRows()` only looks at
the types of the drag, so it works in `dragover`, where browsers hide the data itself.
`readDraggedRowKeys()` reads the keys in `drop` and returns an empty array for anything else.

```vue

<script setup lang="ts">
    import {carriesDraggedRows, readDraggedRowKeys, TableBuilder} from '@table-builder'

    function allowDrop(event: DragEvent): void {
        if (carriesDraggedRows(event.dataTransfer)) {
            event.preventDefault()
        }
    }

    function moveTo(folder: Folder, event: DragEvent): void {
        const ids = readDraggedRowKeys(event.dataTransfer)

        if (ids.length > 0) {
            router.post(route('messages.move'), {ids, folder_id: folder.id})
        }
    }
</script>

<template>
    <TableBuilder :table="table" draggable-rows/>
    <ul>
        <li v-for="folder in folders" :key="folder.id" @dragover="allowDrop" @drop="moveTo(folder, $event)">
            {{ folder.name }}
        </li>
    </ul>
</template>
```

Clicking a row, its row link, its cells' links and its checkbox keep working. Selecting text in a
draggable row with the mouse starts a drag instead, as with any draggable element. Touch screens get
no drag from the browser, so offer another way there, such as a bulk action.

A drag only carries the rows when it starts on the row or tile itself. A link inside it, an image
or a text selection starts the browser's own drag of that element, without the rows. Mark an element
with `data-no-row-drag` to keep a drag that starts on it from carrying the rows too, such as a cell
with a value users copy:

```vue
<template #cell-email="{value}">
    <span data-no-row-drag>{{ value }}</span>
</template>
```

While the [reorder handles](reordering.md) show, `draggableRows` is ignored, so the two drags never
compete: the rows stay undraggable and only the handles drag. Once the handles hide, for example
while the table is sorted on another column, the rows become draggable.

### Nested Rows

The `row-after` slot renders below each row, for option lines or grouped sub-rows. `colspan` is the
full width of a row including the handle, selection and actions columns, and `columns` are the
visible columns. `TableRow` and `TableCell` are exported so those rows look like the rest of the
table.

```vue

<script setup lang="ts">
    import {TableBuilder, TableCell, TableRow} from '@/components'
</script>

<template>
    <TableBuilder :table="table">
        <template #row-after="{row, colspan}">
            <TableRow v-for="option in row.options" :key="option.id" class="bg-muted/30">
                <TableCell :colspan="colspan" class="pl-10">{{ option.name }}</TableCell>
            </TableRow>
        </template>
    </TableBuilder>
</template>
```

## Exposed Methods

```vue

<script setup lang="ts">
    import {useTemplateRef} from 'vue'

    const table = useTemplateRef('table')

    function refresh() {
        table.value?.reload()
    }
</script>

<template>
    <TableBuilder ref="table" :table="table"/>
</template>
```

| Method           | Returns      | Description                                                          |
|------------------|--------------|----------------------------------------------------------------------|
| `reload()`       | `void`       | Refetches the rows (`http`) or reloads the Inertia props (`inertia`) |
| `currentQuery()` | `TableQuery` | The active sort, filters, search, page and per-page                  |
| `exportUrl()`    | `string \| null` | The signed export url with the current state appended. See [Export](export.md) |
| `setSearch(term)` | `void`      | Puts `term` in the global search and sends it with the same debounce as typing, for buttons such as saved searches. See [Power Search](power-search.md) |

## TypeScript

Import types for use in your pages:

```ts
import type {TableData, Column, Filter, BulkAction, PaginationData} from '@/types/table-builder'
```

See [TypeScript Types](typescript.md) for the full interface reference.
