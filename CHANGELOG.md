# Changelog

All notable changes to `laravel-vue-table-builder` will be documented in this file.

## 1.40.1 - 2026-12-23
* Update es-toolkit (npm dev dependency) for a security advisory

## 1.40.0 - 2026-12-22
* The spreadsheet layout gets a column of row numbers at the left edge, like the row headings of Excel, as `role="rowheader"` cells under an empty corner header. It stays in view while the grid scrolls sideways, with a `stickyFirstColumn` right next to it. The numbers continue over the pages from `pagination.from`, and start at 1 on every page without it. The rows of the selected range show their number in bold. The data columns now start at `aria-colindex="2"`.
* When a row has a `rowLinks` entry its number is a link that does what a row click does in the list layout, through the same handler: an Inertia visit, an `href` redirect, `rowLinkTarget: '_blank'`, a `rowLinkMethod` other than `get` or a row modal, with ctrl-, cmd-, shift- and middle click left to the browser for a `get` link. A modal or another method gets a button. A row without a link shows its number as plain text. Only the link in the row of the active cell is in the tab order, with a visible focus ring: Shift + Tab in the first column of a linked row moves to it instead of wrapping to the row above. The active cell scrolls into view clear of the sticky row numbers, the sticky first column and the sticky header row, measured from the rendered header so any column width works.
* Enter on a sort button in the spreadsheet header sorts again. The grid took the key for its own navigation and blocked the click, so only Space sorted. Keys on the header row are now left to its buttons.
* The row numbers are not cells: they are never part of the selection, copy, paste or Delete, and the arrow keys, Home and End skip them. Tab moves from cell to cell past them. Keys and clipboard events while a row link has the focus leave the grid alone.
* The row link is labelled with the new translation `spreadsheet.open_row` (`:number`), which `tranquil-tools/laravel-table-builder` ships from 1.24.1 and the Rust port from 0.10.2. Without it the link falls back to the `row` translation and the number.
* `useTranslations()` also returns `has(key)`, which tells whether a key has a translation.
* No server change: the spreadsheet reads the `rowLinks`, `rowLinkType`, `rowLinkTarget` and `rowLinkMethod` the payload already carries.

## 1.39.0 - 2026-12-22
* The pagination, with the number of results and the per-page selector, shows when all results fit on one page. It was always hidden there, so the total was gone and a larger page size could not be undone. Without results, or without a `total` as with `simplePaginate()` and `cursorPaginate()`, it stays hidden on a single page.
* `TableBuilder::hidePaginationWhenResourceContainsOnePage()` hides it on a single page again. The setting had no effect before. It is sent as `hidesPaginationOnSinglePage` since `tranquil-tools/laravel-table-builder` 1.24, and `TableData` has `hidesPaginationOnSinglePage?: boolean`.
* The renderer supports schema `1.21` and requires `tranquil-tools/laravel-table-builder` `^1.24`.

## 1.38.0 - 2026-12-22
* A number filter, from `numberFilter()` in `tranquil-tools/laravel-table-builder` 1.23, renders as two number inputs, min and max, in the filter dropdown or pinned in the toolbar. Typing applies `min..max` once typing stops, and emptying both removes the filter. The inputs are labelled with the new translations `filters.min` and `filters.max`. `Filter['type']` has `'number'`.
* New exported types `SearchSyntax`, `SearchSyntaxKey`, `SearchSyntaxKeyType` and `SearchSyntaxNotice`, and `TableData` has `searchSyntax?: SearchSyntax | null`. New internal helpers in `lib/search-syntax.ts` find the token under the caret, suggest keys and option values, insert a suggestion and build example tokens per filter type.
* Power search. With `searchSyntax` in the payload, from `withGlobalSearch(syntax: true)` in `tranquil-tools/laravel-table-builder` 1.23, the global search gets a `?` button that opens a reka-ui `Popover` titled "Search syntax": per searchable filter its label and one or two example tokens built from its options and type, plus tips to exclude with a minus, quote values with spaces and separate values with a comma.
* While typing, a list under the search suggests keys (`sta` gives `status:`) and, after the colon, the options of that key, or `today` and `yesterday` for a date filter, leaving out values already in the list. Arrow keys move through it, Enter picks the highlighted suggestion, Tab picks the highlighted or first one, Escape closes it and a click picks one. The input is a `combobox` with `aria-autocomplete="list"`, `aria-expanded` and `aria-activedescendant`, the list a `listbox` of `option`s.
* The notices of `searchSyntax.notices` show under the search in a polite live region, linked to the input with `aria-describedby`. The search input gets its placeholder as `aria-label`. New translations `search_syntax.help`, `open_help`, `intro`, `exclude`, `quote`, `either`, `value` and `suggestions`.
* `setSearch(term)` is exposed on the template ref: it puts the term in the global search and sends it with the same debounce as typing, so buttons such as saved searches can drive the table.
* New component `TableSearch.vue` (internal) renders the global search in both placements. The renderer supports schema `1.20` and requires `tranquil-tools/laravel-table-builder` `^1.23`.

## 1.37.0 - 2026-12-22
* Spreadsheet layout. A table with `layout: 'spreadsheet'`, from `spreadsheet()` in `tranquil-tools/laravel-table-builder` 1.22, renders as a grid of cells with `role="grid"`: an active cell with a focus ring, a range shown as selected cells with `aria-selected`, a sticky header row and, with `stickyFirstColumn`, a sticky first column. A cell the user may not edit is muted and has `aria-readonly="true"`, with the same gating as the inline editors plus `inlineEdit.batchUrl`.
* Arrow keys move the active cell, Ctrl/Cmd + arrow jumps to the edge, Shift + arrow and Shift + click or dragging select a range, Tab and Shift + Tab move to the next or previous cell and leave the grid at its ends, Home and End go to the start or end of the row (with Ctrl/Cmd of the grid) and Ctrl/Cmd + A selects every cell. Enter or F2 opens the editor of a text, number or select cell, typing a character on a text or number cell opens it with that character, Enter saves and moves down, Tab saves and moves right, Escape cancels. Space switches a checkbox or toggle, Delete and Backspace empty the selected cells that may be empty (`nullable` is not `false`).
* Copy writes the selected range to the clipboard as tab separated values: the raw value of an editable cell, the label of a select option, `TRUE` or `FALSE` for a checkbox or toggle and the shown text of a read-only cell. Paste reads tab separated values, quoted cells with tabs, newlines and quotes included, and writes them from the active cell, or fills a selected range with a single value. Numbers take a decimal comma, a select matches an option value or label and a checkbox or toggle reads words like `TRUE`, `1`, `ja` or `nee`. Read-only cells are skipped and counted. Copy and paste listen to the clipboard events while the focus is in the grid.
* Every change of the spreadsheet posts `{changes: [{id, column, value}]}` to `inlineEdit.batchUrl` with the XSRF token, shows the new values at once and rolls them all back on a failure. A `422` marks the cells named in `changes.{index}.value` with `aria-invalid` and their message, shown in the status line for the active cell and on hover. A marked cell gets an opaque background, the `destructive` tint over the `card` color, so a sticky first column never shows the cells under it. A batch above `inlineEdit.batchLimit` is refused before it is sent. After a stored change the table reloads once and `cell-updated` fires for every cell.
* A status line under the grid, a polite live region, reports what was copied, saved or skipped, with the new translations `layout.spreadsheet`, `spreadsheet.label`, `spreadsheet.copied`, `spreadsheet.saved`, `spreadsheet.skipped`, `spreadsheet.too_many` and `spreadsheet.failed`. Sortable headers still sort. Cell slots, row actions, row links, bulk selection, reordering and totals render in the list layout only.
* The layout switch shows a button per entry of `layouts`, with a sheet icon for the spreadsheet, and accepts only those layouts from the url. Without `layouts` it offers the list and the grid as before.
* New component `SpreadsheetGrid.vue` (internal) and helpers in `lib/spreadsheet.ts` and `lib/cell-values.ts` (internal), shared with the inline editors. A cell with a save in flight is skipped by a new paste or Delete. The checkbox and toggle cells use the same `Checkbox` and reka-ui `Switch` as the inline editors, and the sortable headers stay in the tab order. `TableLayout` has `'spreadsheet'`, `TableData` has `layouts?: TableLayout[]` and `stickyFirstColumn?: boolean`, `InlineEditConfig` has `batchUrl?: string | null` and `batchLimit?: number` and `CellEditor` has `nullable?: boolean`.
* The renderer supports schema `1.19` and requires `tranquil-tools/laravel-table-builder` `^1.22`.

## 1.36.1 - 2026-12-22
* Update npm dev dependencies for security advisories (Vite, parse5, semver)

## 1.36.0 - 2026-12-21
* Inline cell editing. A column with `editable` from `tranquil-tools/laravel-table-builder` 1.21 renders an editor in every cell whose row lists the column in `__editable`, when the table has an `inlineEdit.url`. Other cells render as before, and a `cell-{key}` slot still replaces the cell, editor included.
* A text, number or select cell shows its value as a button. A click, or Enter on the focused cell, opens an input or a native select with the raw value. Enter or leaving the input saves, choosing an option saves a select, Escape closes without saving, and a value that did not change is not sent. A number input gets `min`, `max` and a `step` from `step`, or from `decimals` (`0.01` for two). A checkbox or a switch (reka-ui `Switch`) shows at once and saves on a click.
* A change shows in the cell at once. The component posts `{id, column, value}` as JSON to `inlineEdit.url` with the XSRF token, on both transports. A `422` puts the old value back and shows the validation message of `value` under the cell, a `403`, a `404` or any other failure puts the old value back with the new translations `inline_edit.forbidden`, `inline_edit.not_found` or `inline_edit.error`. After a stored change the cell shows the `display` the server returns, the table reloads (scoped by `only` on Inertia, silently over HTTP) and the new event `cell-updated` fires with `{key, column, value, display, row}`.
* Editors work in the table layout and in the title and lines of a grid tile.
* New component `EditableCell.vue` (internal). New exported types `CellEditor`, `CellEditorOption`, `CellEditorType`, `CellUpdate` and `InlineEditConfig`. `Column` has `editable?: CellEditor | null` and `TableData` has `inlineEdit?: InlineEditConfig | null`.
* The renderer supports schema `1.18` and requires `tranquil-tools/laravel-table-builder` `^1.21`.

## 1.35.1 - 2026-12-21
* The README, `docs/installation.md` (new section "Aliases") and the usage guide show the `@table-builder` and `@table-builder/*` paths for `tsconfig.json` next to the Vite alias. Without them `vue-tsc` cannot resolve `@table-builder` and imports such as `@table-builder/lib/row-drag`, which `j87nl/laravel-vue-mailbox` 0.28 uses, while the build still works.

## 1.35.0 - 2026-12-21
* New prop `draggableRows`, default `false`. When set, every row of the table layout and every tile of the grid layout gets `draggable="true"`, so it can be dropped on a target outside the table, such as a folder list. A row that is not selected drags only itself, a selected row drags the selected rows of the current page in page order, which is also what "all results" selected carries. A row without a row key is not draggable. A drag that starts on a link, an image, a text selection or an element with `data-no-row-drag` inside the row does not carry the rows.
* The keys travel in the `dataTransfer` under the new exported constant `TABLE_BUILDER_ROWS_MIME` (`application/x-table-builder-rows`) as a JSON array, with `effectAllowed` set to `move`. The new exported helpers `carriesDraggedRows()` and `readDraggedRowKeys()` let a drop target check the drag in `dragover` and read the keys in `drop`, and `draggedRowKeys()` holds the payload rule. New exported type `DraggedRowKey`.
* New events `row-drag-start` with `{keys, rows, event}` and `row-drag-end` with `{keys, event}`. The dragged rows of the current page are dimmed while the drag lasts, and the dimming clears when the rows of the page change (a poll that returns the same rows keeps it). `row-drag-end` is not guaranteed: browsers fire no `dragend` when the dragged row leaves the page.
* While the reorder handles show, `draggableRows` is ignored, so the rows stay undraggable and only the handles drag, as before. Clicking a row, its links and its checkbox work as before. No new release of `tranquil-tools/laravel-table-builder` is needed.

## 1.34.0 - 2026-12-15
* Each filter preset segment lists the labels of the options it selects, in the order of the preset and separated by commas, such as "Requested, Option, Confirmed". The list is the `title` of the segment, shown on hover, and is linked through `aria-describedby` to visually hidden text, so a screen reader reads it when the segment gets keyboard focus. The labels come from the options of the filter, so no new release of `tranquil-tools/laravel-table-builder` is needed. Toggle filter segments get no description.
* A click on the active filter preset segment switches it off: the filter is cleared like "Clear all" in the list of the filter, so `filter[key]` is removed from the query string, or sent as absent over HTTP, and the server default applies. The page resets and the url is replaced, as with other filter changes, and `aria-pressed` follows. A click on the active segment of a toggle filter still changes nothing.
* The internal type `FilterSegment` has `description?: string`.

## 1.33.1 - 2026-12-15
* A toggle filter with `defaultValue`, sent since `tranquil-tools/laravel-table-builder` 1.20.1, drops `filter[key]` from the query string when the segment equal to `defaultValue` is chosen, instead of setting it. Over HTTP the filter is sent as absent, like other cleared filters. The page still resets and the url is replaced, and the default segment stays highlighted. A toggle filter without `defaultValue` behaves as before.
* `Filter` has `defaultValue?: string`. The renderer requires `tranquil-tools/laravel-table-builder` `^1.20.1`.

## 1.33.0 - 2026-12-15
* A filter with `toggle: true`, from `toggleFilter()` in `tranquil-tools/laravel-table-builder` 1.20, renders as a segmented group at the start of the toolbar, before the filter button: a light grey track with a button per option, the active one white with a light shadow and bold. The group has `role="group"` and the filter label as `aria-label`, each button `aria-pressed`. A toggle filter is never in the filter dropdown, and it does not count as filtered for the empty state.
* A click on a segment applies its value through the same query string or HTTP request as other filters, so the page resets and the url is replaced. A click on the active segment changes nothing. The segments are disabled while the table loads. Several toggle filters each get their own group, in the order they are defined.
* The presets of a `multiple` select filter move from the row above the toolbar into the toolbar, as a segmented group in the same style, with the same highlight rule, `aria-pressed` and filter label prefix. The row above the toolbar is gone.
* The "Only <filter label>…" select added in 1.32.0 is removed. The "Only" action per option in the list of the filter stays. The internal `ui/select` components and the internal type `FilterOnlySelect` are removed, as nothing else uses them.
* On narrow screens the toolbar wraps and each segmented group takes a line of its own.
* `Filter` has `toggle?: boolean`. New internal type `FilterSegment`. The renderer supports schema `1.17` and requires `tranquil-tools/laravel-table-builder` `^1.20`.

## 1.32.0 - 2026-12-15
* Next to the preset pills, every `multiple` select filter with presets gets a select "Only <filter label>…" with the options of the filter. Choosing an option sets the filter to just that value, replacing the selection, through the same query string or HTTP request, so the page resets and the url is replaced.
* While exactly one value of that filter is selected, the select shows it with a blue border, like an active pill. Otherwise it shows its placeholder, built from the existing `filters.only_option` translation, so no new release of `tranquil-tools/laravel-table-builder` is needed.
* The select is disabled while the table loads, like the pills, and is keyboard accessible through reka-ui. The full filter stays in the filter dropdown.
* New internal `ui/select` components (`Select`, `SelectTrigger`, `SelectValue`, `SelectContent`, `SelectItem`) on reka-ui, in the shadcn style of the other ui components. No new dependencies.
* New internal type `FilterOnlySelect` in `types/table-builder.ts`.

## 1.31.3 - 2026-12-14
* A filter with `pinned: true`, from `pinned` on the filter builders of `tranquil-tools/laravel-table-builder` 1.19, renders in the toolbar after the filter button and before the search, with its label and the same control as in the filter dropdown, such as a select, the list of checkboxes of a `multiple` filter with its "Only" and "Clear all" actions, a text input or date inputs. It applies its value through the same query string or HTTP request.
* A pinned filter is left out of the filter dropdown. When every filter is pinned, the filter button is hidden.
* The list of a `multiple` select filter floats over the page when the filter is pinned, instead of pushing the toolbar down. On narrow screens a pinned filter takes a line of its own. A pinned text filter shows no placeholder next to its label, and a pinned date range filter puts its preset select and date inputs on one row that wraps when needed.
* `Filter` has `pinned?: boolean`. The renderer supports schema `1.16` and requires `tranquil-tools/laravel-table-builder` `^1.19`.

## 1.31.2 - 2026-12-14
* The presets of a `multiple` select filter, from `selectFilter(..., multiple: true, presets: [...])` in `tranquil-tools/laravel-table-builder` 1.18, render as a row of pill buttons above the table toolbar. A click sets the filter to exactly the values of the preset through the same query string or HTTP request as ticking options, so the page resets and the url is replaced. The pill whose values equal the current selection, in any order, is highlighted and has `aria-pressed="true"`; a click on it changes nothing. The pills are disabled while the table loads.
* When more than one filter of a table has presets, each pill starts with the label of its filter, such as "Status: Action needed".
* Each option in the list of a `multiple` select filter has an "Only" action that selects just that option, shown on hover, on the active option and always on touch screens. "Clear all" under the list removes every value and is disabled while nothing is selected. Both keep the list open. In the list, `o` selects only the active option and Delete or Backspace clears every value; the "Only" buttons themselves are `aria-hidden`.
* New type `SelectFilterPreset` (`label` and `values`). `Filter.presets` is `DateRangePreset[] | SelectFilterPreset[]`.
* The renderer supports schema `1.15` and requires `tranquil-tools/laravel-table-builder` `^1.18`, which carries the presets and the translations `filters.presets`, `filters.only`, `filters.only_option` and `filters.clear_all`.

## 1.31.1 - 2026-12-08
* A `multiple` select filter looks like the other select filters: a full width field under the filter label with a chevron, showing the selected labels separated by commas and cut off with an ellipsis, or the "show all" label when nothing is selected.
* A click on that field opens the list of checkboxes right below it, as wide as the field, instead of a menu to the side. The list stays open while ticking.
* The field opens with Enter, Space or the down arrow key. In the list the arrow keys, Home and End move, Space or Enter ticks and Escape closes the list without closing the filter panel.
* The field is a button with `aria-expanded` and `aria-haspopup="listbox"`, and the list a `listbox` with `aria-multiselectable` and an option per value. `aria-controls` points to the list only while it is open.
* The keys the field and the list handle, and plain letters, no longer reach the filter panel menu. Other keys, such as shortcuts with Ctrl or Cmd, still reach the page. Tab closes the list and moves the focus on.
* A click on the field while the list is open closes it, also in Safari and Firefox on macOS. On opening, the ticked option scrolls into view.
* The filter panel is no higher than the space on screen and scrolls, so an open list is never cut off.
* The internal `DropdownMenuSub`, `DropdownMenuSubTrigger` and `DropdownMenuSubContent` components added in 1.31.0 are removed. They were never exported from the package.

## 1.31.0 - 2026-12-08
* A select filter with `multiple` (sent by `tranquil-tools/laravel-table-builder` 1.17) renders as a button that opens a list with a checkbox per option instead of a dropdown, without the "show all" option.
* The button of a `multiple` filter shows the selected label, or the first one and how many more (`Open +2`), and the "show all" label when nothing is selected.
* The list opens on a click or tap and with Enter, Space or the right arrow key, and every option is a `menuitemcheckbox`.
* Ticking or unticking an option applies the filter straight away as one comma separated value in the order of the options, such as `filter[status]=open,in_progress`, with the `inertia` and the `http` transport, back on the first page, and keeps the list open.
* Values in the current filter value that are not among the options are dropped on the next tick, and numeric option values are compared as strings.
* Unticking the last option removes the filter from the query, so the server default applies again.
* Quick ticks build on each other while earlier requests are still answering, and the list falls back to the value of the server when a request fails, is cancelled or does not reload the filters.
* `applyFilter()` of `useTableTransport` takes an optional `onFinish` callback, called when the visit or the fetch is done, also when it failed or was cancelled.
* Filters without `multiple` render as before.
* `Filter` has `multiple`.
* The renderer supports schema version `1.14` and requires `tranquil-tools/laravel-table-builder` `^1.17`.

## 1.30.2 - 2026-12-07
* Buttons, including the pagination buttons, fall back from `--radius-md` to `calc(var(--radius) - 2px)` and then `0.375rem`, so they keep their rounded corners in applications that do not define `--radius-md` as a CSS variable, such as Tailwind 3 or a Tailwind 4 theme from a JavaScript config.

## 1.30.1 - 2026-12-07
* The actions on the bulk actions bar stay to the right of the selected count, aligned to the top, and wrap inside their own group when space runs out. The group only drops below the count when less than `16rem` is left next to it, so it follows the width of the table, not of the screen.

## 1.30.0 - 2026-12-07
* `registerDefaultRowActionIcons()` also registers the Lucide icons `archive`, `trash`, `mail`, `mail-open`, `folder-input`, `shield-alert`, `shield-check` and `list-checks`, so a message list resolves its icons without registering them itself. `DEFAULT_ROW_ACTION_ICONS` holds the same map.
* A bulk action or selection preset with `icon` (sent by `tranquil-tools/laravel-table-builder` 1.16) shows that icon on its button on the bulk actions bar, and a bulk action in the menu shows it before its label. The icon resolves like a row action icon, through the `rowActionIcons` prop or `registerRowActionIcons()`. An unknown name shows no icon.
* The bulk actions bar is compact, with smaller buttons. On the left the selected count, with the presets and "Clear selection" on a line below it. On the right, aligned to the top, the actions. They wrap onto a next row inside the bar when space runs out, never past its edge. "Clear selection" carries an `X` icon, as a button and in the menu.
* The count on the bulk actions bar reads "2 selected" ("2 geselecteerd"), without the word for row, from the new translation `bulk_actions.selected_count` of `tranquil-tools/laravel-table-builder` 1.16. A table with `selectionNoun` (sent by `tranquil-tools/laravel-table-builder` 1.16) counts with that noun through `selected_simple` instead, singular for one row: "1 message selected", "3 messages selected".
* The `SelectionNoun` type is exported, and `TableData` has `selectionNoun`.
* `BulkAction` and `SelectionPreset` have `icon`.
* The renderer supports schema version `1.13` and requires `tranquil-tools/laravel-table-builder` `^1.16`.

## 1.29.0 - 2026-12-07
* A bulk action with `button: true` (sent by `tranquil-tools/laravel-table-builder` 1.15) shows as a button on the bulk actions bar, disabled until a row is selected. Actions without the flag stay in the menu.
  When every action is a button there is no menu, and "Clear selection" is a small button of its own. Below the `md` breakpoint and on a touch screen the buttons fold back into the menu.
* `selectionPresets` show as buttons on the bulk actions bar. A click replaces the selection with the rows of the current page whose `__selectionPresets` holds the preset key. A preset that matches no row on the page is disabled.
* The bulk actions bar carries `data-selected-count` with the number of selected rows.
* The `SelectionPreset` type is exported, and `BulkAction` has `button`.
* The renderer supports schema version `1.12` and requires `tranquil-tools/laravel-table-builder` `^1.15`.

## 1.28.0 - 2026-12-04
* A row action with `visit` (sent by `tranquil-tools/laravel-table-builder` 1.14 from `->rowAction(..., replace: true, preserveState: true, preserveScroll: true, only: [...])`) passes those options to its Inertia visit.
  A `get` action to the same page, such as one that opens a dialog through a query parameter, then replaces the history entry and keeps the scroll position and the table state. A non-`get` action can turn off its default `preserveScroll` with `preserveScroll: false`.
  An action without `visit` visits as before.
* The `RowActionVisit` type is exported.
* The renderer supports schema version `1.11` and requires `tranquil-tools/laravel-table-builder` `^1.14`.

## 1.27.0 - 2026-12-04
* Buttons, including the pagination buttons, round their corners with the CSS variable `--button-radius`, falling back to `--radius-md`, so an application can give them its own shape, such as pill buttons.

## 1.26.2 - 2026-12-04
* The table and its empty state get the `--card` background, so they stay visible on a page whose background differs from the card colour.
* Filter selects and the per-page select follow the built-in input (transparent, `--background` in dark mode, input border and focus ring), and the bulk action bar uses `--muted`, instead of fixed white and gray colours.

## 1.26.1 - 2026-12-02
* Without a `confirm` prop or a registered confirm handler, row and bulk actions ask in the component's own dialog instead of `window.confirm()`.
  The dialog shows the message, the action's `confirmText`, and its `confirmButton`/`cancelButton` (default "Apply"/"Cancel"). Closing it counts as cancel.

## 1.26.0 - 2026-12-02
* A row action with `newTab` (sent as `newTab: true` by `tranquil-tools/laravel-table-builder` 1.13 from `->rowAction(..., newTab: true)`) renders as a plain link with `target="_blank"` and `rel="noopener"`.
  The browser opens it in a new tab without an Inertia visit, so the target page does not need to be an Inertia page. With a `confirm` question it asks first and then opens the tab with `window.open()`.
* The renderer supports schema version `1.10` and requires `tranquil-tools/laravel-table-builder` `^1.13`.
* Behaviour change: a sort, filter, search, page or per-page change of the `inertia` transport now replaces the current history entry instead of pushing a new one.
  The url still carries the table state, so a refresh or a shared link lands on the same table, but Back leaves the page instead of stepping through every search term or page.
  Pass `history="push"` to `TableBuilder` (or `history: 'push'` to `useTableTransport`) to keep the old behaviour. `TableHistory` is exported.

## 1.25.1 - 2026-12-02
* Docs: date only columns in date filters, `dateOnly` and the `date` cast detection (`tranquil-tools/laravel-table-builder` 1.12.0).

## 1.25.0 - 2026-12-02
* A compact table (`density('compact')` or `TableBuilder::defaultDensity('compact')`) renders its row action buttons smaller:
  `size-7` instead of `size-8` for icon-only actions and `h-7` instead of `h-8` for labelled ones, so a compact row is no
  longer as tall as the button in it. Coarse pointers keep the touch sizes, and the grid tiles keep their buttons.

## 1.24.2 - 2026-12-01
* Docs: a `sort` request only sorts on `sortable` columns, `%`, `_` and `\` in a search term match literally, and search works on plain `DB::table()` queries (`tranquil-tools/laravel-table-builder` 1.11.2).

## 1.24.1 - 2026-12-01
* A select filter renders its options from `optionList` (sent by `tranquil-tools/laravel-table-builder` 1.11.1) when present, so the "show all" option stays first when the options are keyed by id.
  A JSON object lists integer-like keys before the empty key. Without `optionList` the renderer falls back to `options` as before.

## 1.24.0 - 2026-11-30
* A compact table (sent as `density` by `tranquil-tools/laravel-table-builder` 1.11 from `->density('compact')` or
  `TableBuilder::defaultDensity('compact')`) renders its cells with `px-3 py-1.5` and its headers with `h-9 px-3`
  instead of `p-4` and `h-12 px-4`. The table's own `class(cell: ..., head: ...)` and the column classes still win.
  The density only affects the table layout, not the grid tiles.
* The renderer supports schema version `1.9` and requires `tranquil-tools/laravel-table-builder` `^1.11`.

## 1.23.0 - 2026-11-30
* A column with a `url` (sent as `columnLinks` by `tranquil-tools/laravel-table-builder` 1.10 from
  `->column(..., url: fn ($row) => ...)`) renders its cell as a link, in the table and in a grid tile. A click visits
  the url with Inertia and never follows the row link; a ctrl-, cmd-, shift- or middle click is left to the browser. A
  row whose first cell links has no hidden row link in it.
* The renderer supports schema version `1.8` and requires `tranquil-tools/laravel-table-builder` `^1.10`.

## 1.22.0 - 2026-11-30
* A row link with a `method` other than `get` (sent as `rowLinkMethod` by `tranquil-tools/laravel-table-builder` 1.9
  from `->rowLink(..., method: 'post')`) is sent on a row click as an Inertia visit with that method. Its hidden first
  cell control is a button instead of an `<a href>`, and a ctrl-, cmd-, shift- or middle click does not open it in a new
  tab. A second click while its request is on its way is ignored. GET row links work as before.
* The renderer supports schema version `1.7` and requires `tranquil-tools/laravel-table-builder` `^1.9`.

## 1.21.2 - 2026-11-28
* Require `tranquil-tools/laravel-table-builder` 1.8 and document its search term normalizer: `normalize` on
  `searchInput()` and `withGlobalSearch()`, and `normalizeSearch` on `column()`.

## 1.21.1 - 2026-11-24
* Update the npm lockfile for security advisories in transitive development dependencies.

## 1.21.0 - 2026-11-24
* `searchPlacement: 'above'` (sent by `tranquil-tools/laravel-table-builder` 1.7 from `->searchPlacement('above')` or the
  app-wide `TableBuilder::defaultSearchPlacement('above')`) puts the global search on its own full width row, with the
  filter button, pagination and toolbar buttons on the row below. Without it, or on a table without global search,
  nothing changes.
* The renderer supports schema version `1.6` and requires `tranquil-tools/laravel-table-builder` `^1.7`.

## 1.20.0 - 2026-11-23
* `->bulkActionsAlwaysVisible()` (sent as `bulkActionsAlwaysVisible` by `tranquil-tools/laravel-table-builder` 1.6)
  keeps the bulk actions bar visible without a selection: it shows 0 selected rows and its menu button stays disabled
  until a row is selected, in the table and the grid layout. A table without bulk actions shows no bar. Without the
  option nothing changes.
* The renderer supports schema version `1.5` and requires `tranquil-tools/laravel-table-builder` `^1.6`.

## 1.19.1 - 2026-11-07
* Tiles shown by `gridBelow()` sit one per row on phones and two from `sm`, instead of the two to six of the grid
  layout. The `grid-class` prop still wins.
* The sort select of the grid offers and selects "Default order" when the table's `defaultSort` is not a sortable
  column, instead of showing an empty select.

## 1.19.0 - 2026-11-07
* Column header classes. `headerClasses` on a column (sent as `head_class` by `tranquil-tools/laravel-table-builder`
  1.5) lands on its header cell. The `classes` of a column keep reaching the body and totals cells only, so existing
  tables render as before.
* `hideBelow: 'sm'|'md'|'lg'|'xl'` on a column hides its header, cells and total below that breakpoint with fixed
  classes such as `hidden md:table-cell`, and its `Label: value` line in a tile with `hidden md:flex`. The first
  visible column always shows, so the keyboard row link and the tile title stay. A column the user turns on in the
  columns menu shows at every width until the page reloads.
* `->gridBelow('md')` renders tiles below the breakpoint and the table from it, without a toggle, with the default
  tile, `cell-{key}` slots and the `#tile` slot. The component follows the screen width through `matchMedia`; without
  it the table renders. With `->layoutToggle()` the switch shows the layout on screen, and a choice against the
  automatic layout is kept in the `{name}_layout` query key.
* Touch sizes. On a coarse pointer (`pointer-coarse:`) the toolbar buttons, search input, filter inputs and selects,
  sort select, sortable headers, layout switch, pagination, per-page menu, bulk action menu and choice dialog, row
  action buttons and menu items grow to at least 40px, and the selection checkboxes get a 40px hit area. With a mouse nothing changes. Requires Tailwind CSS 4.1.
* The installation page documents the `@source` line that lets Tailwind scan the component's `.vue` files.
* Supports schema version `1.4` and requires `tranquil-tools/laravel-table-builder` 1.5.

## 1.18.0 - 2026-11-07
* The `RowAction` type has `rowKey`: the row key of its row, the same value as the row's `__key`, sent by
  `tranquil-tools/laravel-table-builder` 1.4. A dialog opened from an action finds its row by that key instead of by
  its url. The row actions page shows how.
* Supports schema version `1.3` and requires `tranquil-tools/laravel-table-builder` 1.4.
* The `docs/` folder ships with the package again, so `vendor/tranquil-tools/laravel-vue-table-builder/docs` holds the
  same pages as the repository.

## 1.17.0 - 2026-11-05
* `registerConfirmHandler()` sets an app-wide confirmation handler for row and bulk actions, so every table asks
  through the app's own dialog without a `confirm` prop on each component. The prop still wins, and `window.confirm()`
  is only the fallback when neither is set.

## 1.16.0 - 2026-11-05
* Icon-only row actions. An action with `iconOnly: true` (from `rowAction(..., iconOnly: true)`,
  `rowActionsIconOnly()` or the app-wide `TableBuilder::defaultRowActionsIconOnly()`) renders as a square
  `size="icon-sm"` button with only its icon; the label becomes its `aria-label` and `title` tooltip. A disabled one
  shows `Label: reason` as its tooltip and accessible name, and a running one shows the spinner in place of the icon. Without a registered
  icon the action keeps its label.
* `registerDefaultRowActionIcons()` registers the Lucide `Pencil` and `Trash2` icons as `pencil` and `trash-2`, the
  names `TableBuilder::defaultRowActionIcons()` gives edit and delete actions, so an app switches to icon buttons in
  one place. `DEFAULT_ROW_ACTION_ICONS` holds the same map.
* Grid layout. A table with `->grid()` renders its rows as tiles: the first visible column as title, the other visible
  columns as `Label: value` lines and the row actions as icon buttons in the footer of the tile. Search, filters,
  pagination, row links, `row-click`, the empty state and bulk selection (a checkbox per tile and a select menu above
  the grid) work as in the table, and a sort select in the toolbar replaces the column headers. The grid shows 2 to 6
  tiles per row depending on the screen width; the `grid-class` prop takes your own column classes.
* `#tile` slot with `row`, `index`, `columns`, `actions`, `run`, `selected` and `link` replaces the content of a tile.
  `cell-{key}` slots also render in the default tile.
* `->layoutToggle()` shows a list/grid switch in the toolbar. The choice is kept in the `{name}_layout` query key with
  an Inertia `router.replace`, so a refresh, the back button and a shared link keep it, and is removed for the default
  layout. With the `http` transport the url is left alone and the choice stays in the component.
* `RowActionButtons` is exported, for custom tiles and `#actions` slots that want the standard buttons.
* `useTableTransport()` returns `applySortValue(sort)` and `currentSortValue()`.
* The select-all checkbox menu is a focusable button named after the bulk actions, in the table header too.
* Drag-to-reorder, the totals footer and the `row-after` slot stay table-only.
* Supports schema version `1.2` and requires `tranquil-tools/laravel-table-builder` 1.3.

## 1.15.0 - 2026-11-04
* A ctrl-, cmd-, shift- or middle click on a linked row opens its row link in a new tab instead of following it in the
  current one. A right click does nothing, rows without a link are unchanged and a row modal still opens its modal.
* Row actions accept the `success` variant: a green button for positive actions such as confirming or marking as paid.
  Before, an unknown variant rendered a button without a background.

## 1.14.0 - 2026-11-03
* A row link is reachable with the keyboard. The first cell of a linked row holds a visually hidden `<a href>`
  (`data-row-link`) named after the first column, so Tab reaches the row, Enter follows its link and a screen reader
  announces it. A row modal gets a hidden button instead. The row is highlighted while that element has keyboard
  focus. A ctrl-, cmd-, shift-, alt- or middle click on the link is left to the browser. When the first cell already
  holds a link, the hidden link is left out. The fallback name uses the `row` translation that laravel-table-builder
  1.2 already ships.
* **Behaviour change:** a click on a button, link, input, label or other control inside a cell no longer also follows
  the row link or emits `row-click`; only the control acts. Use `clickable: false` on a column to keep the whole cell
  out of the row link, as before.

## 1.13.2 - 2026-10-27
* A table renders during Inertia server-side rendering. Reading the sort and filters from the URL no longer touches
  `window` on the server, which threw `ReferenceError: window is not defined`.

## 1.13.1 - 2026-10-27
* The CrudBuilder page explains what `make:crud` generates on the table side: columns from the schema, sortable
  types, global search, pagination and the index action with row links, with an example table class and when to use
  the CrudBuilder instead of TableBuilder alone.

## 1.13.0 - 2026-10-26
* A double click on a row action sends one request. From the click until the request is done, every row action of the
  table is disabled, also while the confirm question is open, so a second click no longer asks twice. The clicked
  button of a non-`get` action gets `aria-busy="true"` and a spinning icon while its Inertia visit or `fetch()` runs.
  The actions are enabled again when the request finishes, fails or is cancelled, and right away when the confirm
  question is cancelled. `get` links and downloads get `aria-disabled` while another action runs. The `run` function
  of the `#actions` slot keeps the same guard.

## 1.12.0 - 2026-10-26
* While an http table is loading and has no rows yet, it shows a pulsing placeholder (`data-testid="table-loading"`)
  instead of the empty state, so a table that is still loading no longer reads as "no data". A reload keeps the
  current rows on screen. The transport exposes the state as `pending`.
* The toolbar and the pagination wrap onto a second line in a narrow container instead of running out of it.

## 1.11.1 - 2026-10-26
* Updates the development dependencies in the lockfile for security advisories: undici 7.30.1 (denial of service via
  excessive content-encodings) and vite 8.3.5 (launch-editor path checks on Windows). The published package is unchanged.

## 1.11.0 - 2026-10-24
* Holding Shift while clicking a row checkbox selects or unselects every row between the last clicked row and this
  one, like Gmail: the range gets the new state of the clicked row. Only rows of the current page are in a range; when
  the last clicked row is not on it, only the clicked row changes. Shift-clicking no longer selects the text of the
  table. Keyboard use and tables without bulk actions are unchanged.
* A row action with an `icon` (from `rowAction(icon: ...)` in laravel-table-builder) shows that icon before its label,
  `aria-hidden`, so the label still names the button. The page maps names to components with
  `registerRowActionIcons({power: Power})` or the new `rowActionIcons` prop, which wins; an unknown name shows the label
  only. `resolveRowActionIcon()` is exported for custom `#actions` slots. Actions without an icon render as before.
* `SUPPORTED_SCHEMA_VERSION` is now `1.1`, the version laravel-table-builder emits with icons.

## 1.10.0 - 2026-10-20
* A row action's `confirm` can be a closure that gets the row, so the question can name it:
  `confirm: fn (App $app) => "Disconnect {$app->name}?"`. The core resolves it per row and the component asks the
  text of the row that was clicked. A row without a text runs without asking. Requires
  `tranquil-tools/laravel-table-builder` 1.1, which this package now requires.

## 1.9.2 - 2026-10-14
* Test hooks for browser recordings, next to the existing `data-filter-*` attributes: the filter toggle is
  `data-testid="table-filter"`, each text and select filter `table-filter-<key>`, plus `table-search`, `table-columns`,
  `table-row` on every data row and `table-empty` on the empty state. The pagination carries `table-count`,
  `table-previous`, `table-next` and `table-per-page`; the compact pagination above the table uses the `table-top-`
  prefix so both stay unique.

## 1.9.1 - 2026-10-14
* The check and cross of a boolean column are named with the translated `export.yes` and `export.no` (`Yes`/`No`,
  `Ja`/`Nee`) instead of `true` and `false`, so screen readers read a word instead of a boolean.

## 1.9.0 - 2026-10-13
* The PHP side moved to the new package `tranquil-tools/laravel-table-builder`, which this package requires, so
  `composer require tranquil-tools/laravel-vue-table-builder` installs both. The namespace `TranquilTools\TableBuilder\`
  is unchanged. This package keeps the Vue component and a small provider that shares the translations with Inertia.
* Configuration now lives in `config/table-builder.php` and translations under `table-builder::`. A published
  `config/vue-table-builder.php` or `lang/vendor/vue-table-builder` keeps working, and the old config key and
  translation namespace keep resolving. The publish tags are now `table-builder-config` and
  `table-builder-translations`.
* The component checks the `schemaVersion` of the payload against `SUPPORTED_SCHEMA_VERSION`: another major throws in
  development and warns in production, a payload without a version warns once in development.
* The bulk-action and reorder endpoints decide between JSON and a redirect on `expectsJson()` alone. An Inertia visit
  asks for HTML, so it still gets the redirect.

* A bulk action can ask for a choice: `bulkAction(choices: [...], choicesLabel: '...')`. The component opens a dialog
  with a select and posts the value as `choice`. The endpoint checks it against the choices of the table it builds
  again, answers `422` on a missing or unknown choice, and passes it to `before`, `each` and `after` as an extra
  argument. Actions without choices call their callbacks exactly as before. `AbstractTable::bulkActionChoice()` gives
  an overridden `performBulkAction()` the validated choice.
* The JSON of a bulk action no longer carries its `beforeCallback`, `eachCallback` and `afterCallback` keys. They were
  always empty objects, and Inertia resolves closures it finds in serialized props.
* `$table->poll(int $seconds)` reloads the rows on an interval, over Inertia and over http, keeping sorting, search,
  the page and the selection. It pauses while rows are selected, a dialog is open, a request runs or the tab is
  hidden, and catches up when the tab is visible again. `poll` is only in the payload when set.
* `$table->rowClass(callable)` sends a class per row as `__class`, merged with the `rowClass` prop, the prop last. A
  row that already has a `__class` value throws a `LogicException`. Tables without it send nothing extra.
* `useTranslations` is exported from the package entry. Its `table.` prefix stripping only applies to the table
  builder's own bundle; other bundles can pass `{group}` to strip the file name they were shared from.

## 1.8.1 - 2026-10-12
* The documented return type of `AbstractTable::for()` includes the Spatie `QueryBuilder` and a `DB::table()` query. A
  table class declaring `public function for(): QueryBuilder` no longer gets a `method.childReturnType` error from
  PHPStan. Spatie stays optional, because the type is only in the docblock. A table class fixture with such return
  types is analysed in CI.
* Explicitly checked ids on a table built on a Spatie `QueryBuilder` are no longer narrowed by the filters of the page
  query, as the docs already promised and as on other query tables: the endpoint builds `for()` again without the
  filter parameters. `ids: ['*']` still follows the posted state.
* Each row carries its raw row key as `__key`, taken before the cells are escaped or formatted, and the component reads
  the selection, the bulk action `ids`, the reorder ids and the `key` of `row-click` from it. A key containing HTML
  characters, such as `A&B`, was posted escaped when a column shared the key.

## 1.8.0 - 2026-10-12
* Rows are identified by a row key instead of `row.id`. The payload carries `rowKey`: the model's `getKeyName()` by
  default, so a model keyed by `uuid` works without configuration, or `id` for plain query and array tables.
  `rowKey('code')` sets another column; `primaryKey()` remains as the older name. Selection, the bulk action `ids`,
  reordering and the new `key` in the `row-click` payload use it. The endpoint matches posted ids on that column when it
  is not the primary key, and chunks a `DB::table()` query by it.
* The selection holds row keys instead of row positions. A selected row stays selected when the rows come back in
  another order, and the selection is kept while paging, sorting or changing the page size, so rows of several pages are
  posted together. Changing a filter or the search clears it, including "Select all N results". The header checkbox is
  checked when every row on the page is selected, and its menu offers "Select this page" whenever that is not the case.
  A row whose key is `0` is posted now instead of being dropped; a row without a key value cannot be selected.
* Tables built on a Spatie `QueryBuilder` honour the posted `state` of a bulk action over all results: the endpoint puts
  the sort and filters on the request and builds the table again, so `allowedFilters()` and `allowedSorts()` read them.
  `filteredQuery($request)` on such a table class builds `for()` again with that request.
* `AbstractTable::refresh()` forgets the built table and builds it again from the current request.

## 1.7.0 - 2026-10-12
* "Select all N results" now does what the docs promised: the component posts `ids: ['*']` instead of the ids on the
  current page, together with `state`, the sort, search and filters the table is showing as a query string. The bulk
  action endpoint takes the table's own sort and filter keys from `state` and runs the action over the table's
  filtered query, so it reaches every matching row on every page. Without `state` the filters of the signed page query
  apply, as before. The selection bar shows the total while all results are selected.
* A bulk action reads its rows in chunks of 1,000 by primary key without the table's sort. A table sorted on another
  column, or with a default sort, skipped rows past the first chunk; it now reaches all of them. Running a bulk action
  no longer adds the sort and eager loads to the table's own query either.
* The `confirm` option of a bulk action is honoured by the Vue component: it asks before posting, through
  `window.confirm()` with `confirmText` below the message, or through the component's `confirm` prop, which now gets
  a second `details` argument with `text`, `confirmButton` and `cancelButton` for bulk actions. `confirm: true` uses
  the new `bulk_actions.confirm` translation. Cancelling posts nothing and keeps the selection.
* `withoutColumnToggle()` and `columnToggle(false)` hide the "Columns" menu for a small or fixed table. The payload
  carries `columnToggle`, which is also `false` when no column can be hidden.
* `BulkAction` and `ConfirmDetails` are exported from the package entry.

## 1.6.1 - 2026-10-12
* A bulk action posted by the http transport gets `{"performed": true}` back from the package route instead of a
  redirect to the page, the same way reordering already answered. The `fetch()` no longer follows the redirect and
  renders the whole page only to throw it away, and success no longer depends on how that page responds. After a
  successful action the selection is cleared and the rows are refetched; after a failed one the selection stays and the
  first validation error or the `message` of the response is shown instead of the generic error.
* The filter toggle in the toolbar has an accessible name, translated through the new `filters.toggle` key.
* Tests cover the bulk action flow of both transports: the selection is cleared and the reloaded rows render after
  success, and the selection and the error stay after a failure.

## 1.6.0 - 2026-10-11
* `total('amount')` adds a footer row with a total per column, computed on the server over every row that matches the
  search and filters, not only the current page. `using` takes `sum`, `count`, `avg`, `min`, `max` or a callback
  receiving the filtered query; `pageOnly: true` totals the current page; `format` turns the value into text and
  `totalsLabel()` labels the row. The component renders a `<tfoot>` with a `total-{key}` slot.
* `exportable()` adds an "Export" button that streams a CSV of the current filtered, searched and sorted rows across all
  pages: UTF-8 with a BOM, read in chunks with `lazy()`, delimiter and decimal separator from the app locale or the
  config, and text cells starting with `=`, `+`, `-`, `@`, a tab or a carriage return prefixed with `'` so a
  spreadsheet never runs them. Columns take `exportAs:` and `export: false`; `columns:` picks, orders and renames them.
  The download runs through a signed package route and `authorizeExport()`; `url:` and `$table->export($request)` serve
  it from a route of your own.
* `filteredQuery(?Request)` on a query table and on `AbstractTable` returns the table's query with the search, filters
  and sort of the request applied and without pagination, for custom exports and reports.
* `rowAction(..., download: true)` renders a plain link with a `download` attribute instead of an Inertia visit, for
  PDFs and other files; a string sets the file name. A confirmed download starts after the question.
* `dateFilter()` and `dateRangeFilter()` take a `timezone` (or the `display_timezone` config): the picked days are read
  in that timezone and compared with the stored datetimes in the application timezone. `dateRangeFilter()` takes an
  `endColumn` to match records whose period overlaps the range (a `null` end is open-ended), and `presets` with a
  `defaultPreset`: built-in `today`, `upcoming`, `past`, `this_week`, `last_week`, `next_week`, `this_month`,
  `last_month`, `next_month` and `this_year`, or callbacks returning `[$from, $until)`. The component shows them in a
  dropdown next to a custom range, and "Any time" clears a default preset with an empty `..` range.
* Reordering numbers rows that share a position in the order the table shows them: the order column first, then the
  other `orderBy` clauses of the `for()` query, then `defaultSort()`, then the key. Ties used to be broken by the key,
  so a dragged row could land next to another neighbour than the one it was dropped on. The first move numbers every
  row from 1.
* Signed package urls (bulk actions, reordering, export) expire after `routes.signature_ttl` minutes (720 by default,
  `null` for no expiry) and carry the table's `signedParameters()`, which `fromSignedParameters()` uses to rebuild a
  table with constructor arguments. Before, the routes created the table with `app()`, which silently built tables bound
  to a record with an empty model. `routes.middleware` runs the routes in a middleware group of your own, such as
  `['web', 'auth']`, so the authorization hooks see the logged-in user. `authorizeBulkAction()`, `authorizeReorder()`
  and `authorizeExport()` fall back to `authorize()`. A refused request now answers `403` instead of a 500 from an
  `UnauthorizedException`, the bulk action route only accepts `AbstractTable` subclasses, and an unknown bulk action or
  a table that is not reorderable answers `404`.
* Icons are imported from `@lucide/vue`, the maintained successor of `lucide-vue-next` that Laravel's starter kits ship.
* Fix the phpstan config, which pointed at a `database` directory that does not exist, and make the codebase phpstan
  and Pint clean. CI runs Pint, phpstan and `vue-tsc` next to the tests.
* Docs: new pages for reordering, totals, export and the security of the package routes.

### Upgrade notes
* Install `@lucide/vue` (`npm install @lucide/vue`), or alias it to `lucide-vue-next` in Vite if you cannot.
* Signed urls rendered before the upgrade carry no expiry and are still accepted until the page reloads. Set
  `routes.signature_ttl` to `null` to keep urls that never expire.
* Run the package routes in your `web` stack with `auth` and authorize your tables, see `docs/security.md`. The default
  middleware stays empty so existing applications keep working.

## 1.5.0 - 2026-10-11
* `rowAction()` defines the buttons of every row in the Table class: a label, a url (string or
  callback) or route name, a method (`get`, `post`, `put`, `patch`, `delete`), an optional
  confirmation and a button variant. `visible` leaves an action out for a row, so policy checks
  never reach the browser, and `disabled` takes a reason that becomes the tooltip. The component
  renders them without an `actions` slot; the slot still wins and now receives the resolved
  `actions` and a `run` function. A `confirm` prop replaces `window.confirm()`.
* `emptyState()` and an `emptyState` prop set the title and description of an empty table, with
  separate texts while a search or filter is active. An `empty` slot receives `filtered`, the texts
  and a `reset` function that clears the search and filters.
* `reorderable('sort_order')` persists a drag-and-drop order on the server. The component posts the
  dragged row and its target to a signed package route, which moves the row within the table's query
  and renumbers the column, rewriting only the rows that changed. Pass `url:` to use a route of your
  own with `performReorder()` and the `ReorderRequest`, or call the `ReorderRows` action directly.
  The handles hide while the table is sorted on another column.
* `dateFilter()` and `dateRangeFilter()` filter a date column with `whereDate`, from and to
  inclusive and either end optional. A range travels as `from..to`.
* `filterQueryKey()` sets the query parameter of filters and search, and `queryPrefix()` replaces
  the table name prefix of every parameter. The resolved keys are sent as `queryKeys` and the
  component uses them. Without either, the parameters stay as they were.
* A filter given an array in the query string is ignored instead of throwing a `TypeError`.
* Fix three type errors when the Vue sources are type-checked with `vue-tsc`.

## 1.4.0 - 2026-10-01
* `reorderable` adds a leading drag handle to every row. Dropping a row on another emits
  `reorder` with `{from, to, row}`; the indexes are positions within the rows currently shown, and
  the component does not move anything itself, so the owner persists the new order and reloads.
* `rowClass` takes a `(row, index)` callback whose result is added to the row's classes, for
  status colours and similar.
* A `row-after` scoped slot renders extra rows under each row, receiving `row`, `index`, `columns`
  (the visible columns) and `colspan` (the full row width including the handle, selection and
  actions columns). `TableRow` and `TableCell` are exported so those rows match the table.
* A row without a row link emits `row-click` with `{row, index, event}` and gets the pointer cursor
  when a listener is bound, so an http table can open a record without a server-side row link.
  Clicks on the handle, selection and actions cells do not reach it, and neither do clicks in a
  column marked `clickable: false`.
* Fix `clickable: false` columns on tables with bulk actions. The clicked cell was matched to a
  column by its position, so the selection checkbox shifted every column by one and the wrong cell
  ignored the row link.

## 1.3.1 - 2026-09-17
* Allow @vueuse/core 15 in the peer range

## 1.3.0 - 2026-09-17
* `TableBuilder` takes a `transport` prop. The default `inertia` behaves exactly as before. With
  `transport="http"` and a `source` url the component fetches its own rows over `fetch()` and keeps
  sort, filter, search, per-page and page state in memory, so a table can be driven by an API that
  has nothing to do with the current Inertia page. Override the request with `fetcher` and the
  response shape with `adapter`. The composable is exported as `useTableTransport` for custom
  components.
* Pagination moved into its own `TablePagination` component and takes a `paginationPosition` prop
  (`top`, `bottom` or `both`). The previous/next buttons are now `disabled` instead of swapped for
  a look-alike `span`.
* Cells take a `cell-{key}` scoped slot receiving `row`, `value`, `index` and `column`. An `actions`
  slot adds a trailing column per row, and a `toolbar` slot adds controls next to the column
  selector.
* `column(..., boolean: true)` renders a check or cross icon instead of the raw value.
* `textFilter()` renders a debounced text input instead of a dropdown. It matches with a `LIKE`
  wildcard and ignores case; `selectFilter()` and `callbackFilter()` keep their exact,
  case-sensitive matching.
* Bulk actions posted over the http transport send the `X-XSRF-TOKEN` header and same-origin
  credentials. Without them Laravel rejected every bulk action on a web route with a `419`.
* A response that a newer request has overtaken is discarded instead of overwriting fresher rows,
  and changing `source` or `transport` after mount reloads the table.
* The Vue test suite runs on GitLab CI next to Pest.

## 1.2.3 - 2026-09-02
* Fix the header of the column named by `defaultSort` doing nothing when clicked. The column arrives sorted in the
  default direction, so the next step in the cycle cleared the `sort` parameter that was never in the URL, and the
  server re-applied the same default. That column now toggles between ascending and descending.

## 1.2.2 - 2026-08-24
* Update rowlink newtab call from `->rowLink($callback, href: true)->rowLinkTarget('_blank')` to `->rowLink($callback, href: true, newTab: true)`.

## 1.2.1 - 2026-08-24
* `rowLinkTarget('_blank')` opens a row link in a new tab. Without it rows still navigate in the
  current tab, so existing tables are unaffected. Combines with every row link type; the payload
  carries the target as `rowLinkTarget`.

## 1.2.0 - 2026-08-14

Released together with form-builder 1.2.0 and crud-builder 1.2.0.

* Drop the undeclared `lodash-es` import from `TableBuilder.vue`; search debouncing uses
  `useDebounceFn` from `@vueuse/core`, which consumers already have. The undeclared import broke
  `npm run build` in projects that had not installed `lodash-es` by chance.
* `package.json` declares the real import closure as `peerDependencies` with supported ranges
  (`reka-ui: ^2.9.4` among them). The old `dependencies` block resolved nothing and listed
  `laravel-vue-i18n`, which no source file imports.
* The manifest, lockfile, CI config and frontend tooling configs are `export-ignore`d, so dist
  installs carry only `resources/`, `src/`, `config/` and `routes/`.

## 1.1.1 - 2026-07-30
* **Breaking (security):** the bulk action route now validates its signature through Laravel's `ValidateSignature` middleware. Requests with a missing, tampered or expired signature are rejected with a `403` instead of being executed. Bulk action URLs generated by earlier versions were accepted unsigned.
* **Breaking:** the `columns[]` query parameter is applied server-side again. Hideable columns that are not listed in it now come back as `hidden`, instead of the parameter being ignored.
* `TableBuilder` no longer shadows `HasColumns::column()` and `HasColumns::columns()`. `classes:`, `highlight:`, `searchable:`, a `Closure` for `sortable:`, deriving a `key` from the `label`, replacing a column by re-registering its key, `defaultColumnCanBeHidden()` and `defaultHighlightFirstColumn()` all work now. Only `key` and `label` remain safe to pass positionally.
* Fix double filtering of unpaginated query builder results: the fetched rows were run through the in-memory collection filter again with the unsplit search term, so multi-word searches returned nothing. Array and `Collection` resources keep their in-memory filtering.
* Fix conditional class arrays on a column: `['w-16' => true, 'hidden' => false]` produced `"1 "` instead of `w-16`. Nested plain arrays still flatten.
* Accept a custom password field name in `bulkAction(requirePassword: 'current_password')`; the argument was typed `bool` and raised a `TypeError`. Note that the bundled Vue component does not prompt for a password and the package does not verify one.
* Serialize `allPerPageOptions()` as a JSON array again instead of an object with preserved keys.

## 1.1.0 - 2026-07-30
* **Breaking:** string values of columns without an `as:` closure are now escaped before they are sent to the frontend. Every cell is rendered with `v-html`, so raw model data previously reached the DOM unescaped. Columns that relied on that implicit HTML must now return an `Illuminate\Support\HtmlString` from an `as:` closure. Non-string values (int, bool, `null`, array) are unaffected.
* Add a Pest test suite covering the builder, query builder, concerns, components, the `make:table` command and the bulk action endpoint
* Run the test suite on GitLab CI for merge requests and pushes to `main`
* Document the escaping rule and correct stale documentation on columns, search, sorting, pagination, global defaults and bulk action security

## 1.0.12 - 2026-07-15
* Auto-derive per-table name from the configurator class and namespace page/perPage/filter params so multiple tables work without manual names

## 1.0.11 - 2026-07-15
* Automatically namespace pagination and query parameters per table by deriving the table `name` from the configurator class name (e.g. `LatestErrorsTable` → `latest_errors`). Multiple tables on one page no longer share the same `perPage`/`page`/search parameters. An explicit `name()` call still overrides the derived name.

## 1.0.10 - 2026-06-17
* Add `only` prop + client-side URL computation for prev/next to enable Inertia partial reloads per table while preserving other tables' page params in the URL

## 1.0.9 - 2026-06-15
* Add `href: true` parameter to `rowLink()` for plain browser navigation
* Fixed opening `rowModal`

## 1.0.8 - 2026-06-15
* `as:` callback return values are now escaped as plain text by default. Return an `HtmlString` instance to render raw HTML.

## 1.0.7 - 2026-06-03
* Add configurable table size dropdown in the pagination footer

## 1.0.6 - 2026-06-02
* Added pagination reset after filter changes

## 1.0.5 - 2026-05-27
* Drop return type 'mixed' from `AbstractTable::for()` to allow for more specific return types in implementations without causing type errors

## 1.0.4 - 2026-05-27
* Add documentation
* Add return types to `AbstractTable::for()`

## 1.0.3 - 2026-05-26
* Internalize all UI components to drop shadcn/ui requirement
* Add `button`, `input`, `checkbox`, `dropdown-menu` components under `resources/js/components/ui/`
* Add `useModal` composable
* Update all `@/` imports to relative paths

## 1.0.2 - 2026-05-12
* Add `->class(cell: '', head: '')` method to `TableBuilder` for global cell and header class overrides

## 1.0.1 - 2026-04-17
* Add Laravel 13 support

## 1.0.0 - 2026-04-08
* Cleanup and refactor for 1.0 release
* Added translations for global search, pagination and bulk actions

## 0.9 - 2026-04-07
* Add bulk action support with checkbox selection and action dropdown

## 0.8 - 2026-04-03
* Show which column is currently being sorted in which direction

## 0.7 - 2026-04-03
* Base sorting on table name when not using default name to allow multiple tables on one page

## 0.6 - 2026-03-25
* Apply defaultSort to query when no sort param is present

## 0.5 - 2026-03-20
* Use `fetch()` + `openModal` for row modal links instead of Inertia `router.visit()`

## 0.4 - 2026-03-20
* Add `callbackFilter()` method to support custom filter logic via a callable callback
* Support callable callbacks on `Filter` component, applied in `QueryBuilder` instead of default constraint
* Fix filter dropdown: correct option value/label binding, active value binding, and close dropdown on selection
* Fix `TableBuilder::toArray()` to use `filters()` (with request values applied) instead of raw `$this->filters`

## 0.3 - 2026-03-18
* Add clickable-parameter to table columns
* Pass original Eloquent model instances to TableBuilder column as() callbacks
* Make ->withGlobalSearch() unrequired & add/fix functionality for global search

## 0.2 - 2026-01-09
* Implemented search functionality and column toggling. Fixed tablebuilder for usage
* Made (normal) rowlink work
* Add support for as function and actions

## 0.1 - 2025-12-10
* Initial release
