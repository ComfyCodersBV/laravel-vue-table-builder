# Spreadsheet Layout

The spreadsheet layout renders a table as a grid of cells, like a spreadsheet: a cell cursor you move with the
keyboard, a range you select with the mouse or Shift, copy as tab separated values and paste into the cells you may
edit. The editing itself is [inline editing](inline-editing.md): the same `editable` columns, the same
`authorizeEdit()` and `can()` checks, the same validation. Filters, search, sorting and pagination keep working.

```php
public function authorizeEdit(Request $request, string $column): bool
{
    return $request->user()->can('tasks.update');
}

public function configure(TableBuilder $table): void
{
    $table
        ->spreadsheet()
        ->stickyFirstColumn()
        ->column('title', editable: Editable::text()->rules(['required', 'max:255']))
        ->column('status', editable: Editable::select(TaskStatus::options()))
        ->column('hours', editable: Editable::number(decimals: 2, min: 0))
        ->column('billable', editable: Editable::checkbox())
        ->column('is_locked', editable: Editable::toggle())
        ->column('created_at', 'Created')
        ->paginate(50);
}
```

`->spreadsheet()` is short for `->layout('spreadsheet')`. `->stickyFirstColumn()` keeps the first column in view
while the grid scrolls sideways. The header row always stays in view while it scrolls down.

## Letting the User Switch

`->layoutToggle()` takes the layouts to offer. Without a list it offers the list and the tiles, as before:

```php
$table->layoutToggle(['table', 'spreadsheet']);          // list by default, the user may switch to the spreadsheet
$table->spreadsheet()->layoutToggle(['table', 'spreadsheet']);
$table->layoutToggle(['table', 'grid', 'spreadsheet']);  // all three
```

The default layout is always on the switch. The choice lives in the `layout` query key, like the
[grid layout](grid-layout.md#letting-the-user-switch), and a layout in the url that is not on the switch is ignored.

## Keyboard

| Key | Action |
|-----|--------|
| Arrow keys | Move the active cell |
| Ctrl/Cmd + arrow | Jump to the first or last cell of the row or column |
| Shift + arrow | Grow or shrink the selected range |
| Tab / Shift + Tab | Next or previous cell, wrapping to the next or previous row. At the ends the focus leaves the grid |
| Home / End | First or last cell of the row, with Ctrl/Cmd the first or last cell of the grid |
| Enter | Open the editor of a text, number or select cell, otherwise move down. Shift + Enter moves up |
| F2 | Open the editor |
| Typing a character | On a text or number cell, open the editor with that character |
| Space | Switch a checkbox or toggle cell |
| Delete / Backspace | Empty the selected cells that may be empty |
| Escape | Close the editor without saving, or collapse the range to the active cell |
| Ctrl/Cmd + A | Select every cell of the page |
| Ctrl/Cmd + C | Copy the selected range |
| Ctrl/Cmd + V | Paste from the active cell |

In the editor, Enter saves and moves down, Shift + Enter saves and moves up, Tab saves and moves to the next cell,
and leaving the editor saves. A value that did not change is not sent.

With the mouse, a click selects a cell, Shift + click or dragging selects a range, a double click opens the editor and
a click on a checkbox or toggle switches it.

## Copy and Paste

Copy writes the selected range to the clipboard as tab separated values, which Excel, Numbers and Google Sheets read.
An editable cell copies its raw value, a select its option label and a checkbox or toggle `TRUE` or `FALSE`. A
read-only cell copies the text it shows.

Paste reads tab separated values and writes them from the active cell to the right and down, cut off at the edges of
the page. A single value pasted over a selected range fills the whole range. Every value is read for the type of its
cell:

- a number may use a decimal comma (`1,5`), an empty value is empty
- a select matches an option value or an option label, ignoring case
- a checkbox or toggle reads `TRUE`, `1`, `yes`, `ja`, `x` and `FALSE`, `0`, `no`, `nee` or an empty value

Read-only cells are skipped, and the status line under the grid says how many. Quoted values with tabs, newlines or
quotes inside them are read like Excel writes them.

## How a Change Is Stored

Every change, a single edit as well as a paste or Delete over a range, goes to the signed `table.update-cells`
endpoint in one request:

```json
{"changes": [{"id": 1, "column": "hours", "value": 1.5}, {"id": 2, "column": "status", "value": "done"}]}
```

The cells show the new values at once. The endpoint checks every cell like a single
[inline edit](inline-editing.md#how-a-change-is-stored) and validates all of them before it stores anything, so a paste
is saved whole or not at all. A value that does not fit answers 422 with the message under `changes.{index}.value`:
the grid then puts every cell of that paste back and marks the cells that failed with an opaque `destructive` tint, which also covers the sticky first column. The message of the active cell shows
in the status line, and on hover. A 403, a 404 or a network error puts the cells back with the
`inline_edit.forbidden`, `inline_edit.not_found` or `inline_edit.error` message. The saves run in one database
transaction, so a `saveUsing()` that throws rolls back the cells stored before it.

A request holds at most 500 changes, set by `table-builder.inline_edit.batch_limit` in `config/table-builder.php`. A
paste over more cells is refused in the browser with the `spreadsheet.too_many` message, before anything is sent.

After a stored change the table reloads once, and `cell-updated` fires for every cell.

## Read-only Cells

A cell is editable when its column has an editor, `authorizeEdit()` allows the column and the row lists the column in
`__editable`, so `can()` allows it on that row. Every other cell is shown muted with `aria-readonly="true"` and
cannot be changed by typing, Delete or paste. Delete also skips a cell that may not be empty: a checkbox, a toggle and
an editor whose `rules()` hold `required` send `nullable: false`.

The spreadsheet needs `inlineEdit.batchUrl` from `tranquil-tools/laravel-table-builder` 1.22. Without it every cell is
read-only, but navigating and copying still work.

## Accessibility

The grid has `role="grid"` with `aria-multiselectable`, rows `role="row"` and cells `role="gridcell"` with
`aria-selected`, `aria-readonly` on read-only cells and `aria-invalid` on a cell that failed. Of the cells only the
active one is in the tab order, so Tab enters the grid at the active cell, after the sort buttons of the header. A
cell whose save is still running is skipped by a new paste or Delete. The status line under the grid is a polite live region
that reads the result of a copy, a paste or a save.

## What It Does Not Render

The spreadsheet renders the cell values, not your `cell-{key}` slots, row actions, bulk action checkboxes, row links,
drag-to-reorder, the totals footer or the `row-after` slot. Switch to the list layout for those. A column hidden with
the column toggle is left out of the grid, `hideBelow` is ignored so the columns of the grid stay the same at every
width.
