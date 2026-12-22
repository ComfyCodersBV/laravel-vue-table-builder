# Inline Editing

Let users change a cell in place, like in a spreadsheet. Give the column an editor in the Table
class and the package validates and stores the value itself:

```php
use TranquilTools\TableBuilder\Components\Editable;

public function for(): Builder
{
    return Task::query()->whereBelongsTo(auth()->user()->team);
}

public function configure(TableBuilder $table): void
{
    $table
        ->column('title', editable: Editable::text()->rules(['required', 'max:255']))
        ->column('status', editable: Editable::select([
            'open' => 'Open',
            'in_progress' => 'In progress',
            'done' => 'Done',
        ]))
        ->column('hours', editable: Editable::number(decimals: 2, min: 0, max: 999.99))
        ->column('estimate', editable: Editable::number(min: 0, max: 100))
        ->column('billable', boolean: true, editable: Editable::checkbox())
        ->column('is_pinned', boolean: true, editable: Editable::toggle());
}
```

Requires `tranquil-tools/laravel-table-builder` 1.21. Editing needs a [Table class](table-classes.md)
built from a query: the component posts each change to a signed package route that creates the
table again from its url. A table on a collection, or built with `TableBuilder::for()` in a
controller, shows its cells read only. No cell is editable until the table class overrides
[`authorizeEdit()`](#authorization).

## Editors

| Editor                                        | Shows                                     | Saves                     | Validates                                         |
|-----------------------------------------------|-------------------------------------------|---------------------------|---------------------------------------------------|
| `Editable::text()`                            | the value, a text input after a click     | on Enter or when the input loses focus | a string or empty                    |
| `Editable::select(array $options)`            | the value, a select after a click         | when an option is chosen  | one of the option keys, or empty                  |
| `Editable::number($decimals, $min, $max, $step)` | the value, a number input after a click | on Enter or when the input loses focus | numeric, an integer for `decimals: 0`, at most `decimals` decimals otherwise, within `min` and `max` |
| `Editable::checkbox()`                        | a checkbox                                | at once, on a click       | a boolean                                         |
| `Editable::toggle()`                          | a switch                                  | at once, on a click       | a boolean                                         |

Escape closes a text, number or select editor without saving, and a value that did not change is
not sent. The number input gets `min`, `max` and `step` (by default `1` for an integer and `0.01`
for two decimals), but the server decides: it checks the same bounds again.

The type rules check the kind of value, not what the database column holds. Add the limits of the
column yourself, such as `rules(['required', 'max:255'])` on a text editor for a `NOT NULL`
`varchar(255)`, and `min` and `max` on a number editor, so a value that does not fit answers `422`
instead of a database error. An empty text or number is sent as `null`. `step` only sets the step
of the input: the server does not check it.

A row that may not edit the cell renders it as a plain column. Give a checkbox or toggle column
`boolean: true`, so those rows show a check or a cross instead of the raw `true` or `false`.

The select options keep the order they are given in. Their keys may be integers: the endpoint
stores the key of the matching option, so `[1 => 'Low', 2 => 'High']` stores the integer `2`.

## Editor Options

| Method                                   | Description                                                                    |
|------------------------------------------|--------------------------------------------------------------------------------|
| `rules(array $rules)`                    | Extra validation rules on top of those of the editor type, such as `['required', 'max:255']` |
| `can(fn ($row): bool)`                   | Allow the editor per row. A row where it returns `false` shows the cell read only, and the endpoint answers `403` for it |
| `saveUsing(fn ($row, $value): void)`     | Store the value yourself instead of filling the column on the row              |
| `placeholder(?string $placeholder)`      | The text shown in an empty cell and in an empty input                          |

```php
$table->column('hours', editable: Editable::number(decimals: 2)
    ->can(fn (Task $task) => ! $task->is_locked)
    ->saveUsing(fn (Task $task, ?float $hours) => $task->timeEntries()->latest()->first()?->update(['hours' => $hours])));
```

## How a Change Is Stored

The component posts `{id, column, value}` to the signed `table.update-cell` route. The endpoint:

1. answers `403` when [`authorizeEdit()`](#authorization) refuses the column;
2. answers `404` for a column without an editor, and for a row that is not in the query of the
   table, without its filters and search, so a user can only change the rows the table could show;
3. answers `403` when `can()` refuses the row;
4. validates the value against the rules of the editor and `rules()`, and answers `422` with the
   message on `value` when it does not fit;
5. calls `saveUsing()`, or fills the column on the Eloquent model and saves it, so casts, mutators
   and model events run. A table on a query builder without a model gets an `update` of that row.

A JSON request gets the stored value back, rendered the same way as the cell:

```json
{"updated": true, "value": "Ship it", "display": "SHIP IT", "editable": true}
```

`display` is what the column renders after its `as` callback, `editable` is `false` when `can()` no
longer allows the row. A request that does not expect JSON is redirected back.

The model is filled with `forceFill()`, so the column does not need to be in `$fillable`: declaring
the column editable is the permission. An editable column on a relationship, such as
`category.name`, has no single row to fill and needs `saveUsing()`, otherwise `column()` throws an
`InvalidArgumentException`.

## In the Component

The cell shows its usual value until it is clicked, or focused with Tab and opened with Enter. A
checkbox or switch shows at once. A cell with a `cell-{key}` [slot](vue-component.md#slots) renders
the slot and no editor.

A change shows in the cell straight away. When the server refuses it, the cell goes back to the
old value and shows the reason under it: the validation message for a `422`, and a translated
message for a `403`, a `404` or any other failure. After a stored change the component reloads the
table, scoped by the `only` prop on the Inertia transport and silently on the [HTTP transport](http-transport.md),
so totals, filters and sorting follow the new value, and emits `cell-updated` with
`{key, column, value, display, row}`.

Editors work in the table and in the [grid layout](grid-layout.md), in the title and the lines of a
tile. The [spreadsheet layout](spreadsheet-layout.md) edits the same columns with a cell cursor, keyboard navigation,
copy and paste, and stores every change through the batch endpoint `table.update-cells`.

## Authorization

Every change runs through the table, the same way the [other package routes](security.md) do:

```php
public function authorizeEdit(Request $request, string $column): bool
{
    return $request->user()->can('update', Task::class);
}
```

`authorizeEdit()` returns `false` until you override it, so no column is editable before you decide who may write. The payload applies the same check: a column the user
may not edit, or a row `can()` refuses, carries no editor, so nobody sees a control they cannot
use.

## Payload

```json
{
    "columns": [
        {"key": "hours", "editable": {"type": "number", "options": [], "decimals": 2, "min": 0, "max": 999.99, "step": null, "placeholder": null, "nullable": true}}
    ],
    "data": [
        {"id": 1, "hours": "1.50", "__key": 1, "__editable": {"hours": "1.50"}}
    ],
    "inlineEdit": {
        "url": "https://example.test/table/update-cell?table=...&signature=...",
        "batchUrl": "https://example.test/table/update-cells?table=...&signature=...",
        "batchLimit": 500
    }
}
```

`nullable` is `false` for a checkbox, a toggle and an editor whose `rules()` hold `required`. `batchUrl` and
`batchLimit` serve the [spreadsheet layout](spreadsheet-layout.md).

`editable` on a column is `null` without an editor. A row carries `__editable`, the raw value of
every cell it may edit, before `as`. The raw value goes to the browser, so do not make a column
editable whose raw value the user may not see. `inlineEdit` is `null` when no column can be edited.
