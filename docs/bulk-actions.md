# Bulk Actions

Bulk actions let users select one or more rows and apply an action to all of them. Actions are processed server-side via
a signed POST route.

## Basic Usage

```php
$table->bulkAction(
    label: 'Delete',
    each: fn($user) => $user->delete(),
);
```

## Signature

```php
bulkAction(
    string $label,
    ?callable $each = null,
    ?callable $before = null,
    ?callable $after = null,
    bool|string $confirm = '',
    string $confirmText = '',
    string $confirmButton = '',
    string $cancelButton = '',
    bool|string $requirePassword = false,
    array $choices = [],
    string $choicesLabel = '',
    bool $button = false,
): self
```

## Parameters

| Parameter         | Type             | Default | Description                                                              |
|-------------------|------------------|---------|--------------------------------------------------------------------------|
| `label`           | `string`         | -       | Button label shown in the UI                                             |
| `each`            | `callable\|null` | `null`  | Called once per selected row; receives the model instance                |
| `before`          | `callable\|null` | `null`  | Called once before processing starts; receives the array of IDs          |
| `after`           | `callable\|null` | `null`  | Called once after all rows are processed; receives the array of IDs      |
| `confirm`         | `bool\|string`   | `''`    | Show a confirmation dialog; pass `true` or a custom message string       |
| `confirmText`     | `string`         | `''`    | Body text inside the dialog                                              |
| `confirmButton`   | `string`         | `''`    | Confirm button label                                                     |
| `cancelButton`    | `string`         | `''`    | Cancel button label                                                      |
| `requirePassword` | `bool\|string`   | `false` | Password field name to send along; `true` becomes `password` (see below) |
| `choices`         | `array`          | `[]`    | Value => label options the user picks one from before posting (see below) |
| `choicesLabel`    | `string`         | `''`    | Label of the select in the choice dialog; falls back to `label`          |
| `button`          | `bool`           | `false` | Show the action as a button on the bar instead of in the menu (see below) |

## Callbacks

### `each` - per-row processing

```php
->bulkAction('Activate', each: fn($user) => $user->update(['active' => true]))
```

Rows are processed in chunks of 1,000 by primary key (`chunkById`), so a table sorted on another column still reaches
every row and memory stays flat.

### `before` and `after` - hooks

```php
->bulkAction(
    label: 'Export',
    before: fn($ids) => logger('Starting export for ' . count($ids) . ' users'),
    each: fn($user) => $user->export(),
    after: fn($ids) => logger('Export complete'),
)
```

## Confirmation Dialog

```php
->bulkAction(
    label: 'Delete',
    each: fn($user) => $user->delete(),
    confirm: 'Are you sure you want to delete the selected users?',
    confirmText: 'This action cannot be undone.',
    confirmButton: 'Yes, delete',
    cancelButton: 'Cancel',
)
```

Pass `true` to use the default translated confirmation message (`bulk_actions.confirm`).

The Vue component asks before it posts, through the same mechanism as [row actions](row-actions.md#how-they-run):
the component's `confirm` prop, else the handler registered with `registerConfirmHandler()`, else its own dialog
with the message as title, `confirmText` below it and `confirmButton`/`cancelButton` as its buttons. The prop and the handler get the message and the other texts:

```vue
<TableBuilder
    :table="table"
    :confirm="(message, details) => dialog.ask(message, details?.text, details?.confirmButton, details?.cancelButton)"
/>
```

`details` is only passed for bulk actions; a row action calls the prop with the message alone, already resolved for
the clicked row when its `confirm` is a closure ([Confirmation Per Row](row-actions.md#confirmation-per-row)).
Cancelling keeps the selection and posts nothing.

## Choices

A bulk action can ask for one value before it runs, such as a folder, a status or a user:

```php
->bulkAction(
    label: 'Move to',
    before: fn (array $ids, string $folderId) => $move->handle($ids, $folderId),
    choices: $folders->pluck('name', 'id')->all(),
    choicesLabel: 'Folder',
    confirmButton: 'Move',
)
```

The Vue component opens a dialog with a select instead of the confirmation: its title is the `confirm` string or the
label, `confirmText` goes below it, and `confirmButton` and `cancelButton` label its buttons. The request carries the
picked value as `choice`, always as a string.

The endpoint builds the table again and checks `choice` against the keys of its `choices`, so a value the table does
not offer, or no value, answers `422` with an error on `choice`. Choices are never taken from the client.

The callbacks of an action with choices get the choice as an extra argument:

| Callback | Arguments                |
|----------|--------------------------|
| `before` | `array $ids, string $choice` |
| `each`   | `$row, string $choice`       |
| `after`  | `array $ids, string $choice` |

An action without choices calls its callbacks exactly as before: `before` and `after` with `$ids`, `each` through
`Collection::each()`. A posted `choice` is ignored for such an action.

The callbacks are stored as `Closure`, so pass closures or first-class callables such as `$this->move(...)`. A string
naming a built-in function, such as `'strtoupper'`, would not work anyway: it refuses the extra argument.

If you override `performBulkAction()`, read the validated choice with `$this->bulkActionChoice()`.

## Password Confirmation

Mark an action as requiring the user's password. `true` becomes the field name `password`; pass a string for a custom
field name:

```php
->bulkAction(
    label: 'Permanently Delete',
    each: fn($user) => $user->forceDelete(),
    requirePassword: true,
)

->bulkAction(
    label: 'Permanently Delete',
    each: fn($user) => $user->forceDelete(),
    requirePassword: 'current_password',
)
```

> **Warning:** this only travels along in the `requirePassword` key of the action payload. The bundled Vue component
> does not prompt for a password, and the package does not verify one server-side. Treat it as a hint for your own
> frontend, and check the password yourself in `authorize()` if you depend on it.

## Row Key

The component identifies rows by their row key: it is what a selection holds, what `ids` contains, what a reorder posts
and the `key` of `row-click`. The table sends it as `rowKey`. By default it is the model's `getKeyName()`, so a model
with `protected $primaryKey = 'uuid'` works without configuration; plain query and array tables use `id`.

Set it when rows are identified by another column:

```php
$table->rowKey('code');
```

The endpoint then matches posted ids on that column (`whereIn('code', $ids)`), and a plain `DB::table()` query is
chunked by it. The column has to be in the row data the table sends, and unique. Each row also carries the raw key
value as `__key`, taken before the cells are escaped or formatted, and the component reads that one: a key like `A&B`
is posted as `A&B`, even when a column on the same key shows it escaped or reformatted by its `as`. `primaryKey()` is
the older name for the same setting.

## Selecting Rows

In the frontend, users can:

- **Select individual rows** via the row checkbox
- **Select a range** by holding Shift while clicking a row checkbox: every row between the last clicked row and this
  one gets the new state of this row, so a Shift-click selects or unselects the whole range, like Gmail. The range only
  covers the rows of the current page; when the last clicked row is on another page, or there is none yet, only the
  clicked row changes. Rows without a row key are skipped. Keyboard use is unchanged
- **Select all on this page** via the header checkbox
- **Select all results** (across all pages) via the "Select all N results" prompt that appears after selecting the
  current page

The selection holds row keys, not positions, so a selected row stays selected when the rows come back in another
order. It is kept while the user pages, sorts or changes the page size, so rows from several pages can be selected
and are posted together. Changing a filter or the search clears the selection, including "all results": the rows the
user picked may no longer be in the list they are looking at. A row without a row key value cannot be selected.

When "all results" is selected, the selection bar shows the total and the component posts `ids: ['*']` together with
`state`: the sort, search and filters the table is showing, as a query string (`filter[status]=open&sort=-created_at`,
namespaced like every table parameter). The endpoint runs the action over the table's `filteredQuery()` with that
state, so it reaches exactly the rows matching what the user sees, across every page, in chunks. Only the table's own
sort and filter keys are taken from `state`; everything else in it is ignored.

Without `state` (an older frontend, or your own client posting `['*']`) the filters from the page query the bulk action
url was signed with are used, as before. Posted ids other than `['*']` are never narrowed by filters, on a Spatie
`QueryBuilder` table neither: the endpoint builds `for()` again without the filter parameters of the page query.

A table built on a Spatie `QueryBuilder` honours `state` too: the endpoint puts the posted sort and filters on the
request and builds the table again, so the `allowedFilters()` and `allowedSorts()` in `for()` read them. This needs
`for()` to build the Spatie query from the current request, which is what `SpatieQueryBuilder::for(User::class)` does
when you pass no request of your own.

If you override `performBulkAction()` on an `AbstractTable`, `$ids === ['*']` means "everything in
`$this->filteredQuery()`", which already carries the posted state:

```php
public function performBulkAction(int $key, array $ids): void
{
    $query = $ids === ['*'] ? $this->filteredQuery() : User::query()->whereKey($ids);

    $query->reorder()->chunkById(1000, fn ($users) => $users->each->archive());
}
```

## Security

Bulk action urls are signed by the server with an expiry and posted to the package route
`table.bulk-action`. The signature covers the table class, its signed parameters, the action key and
the query string of the page, so none of them can be swapped. The posted `ids` and `state` are not
part of it, but they only ever select rows within the table's own `for()` query: `state` can narrow
the rows with the table's own filters and search, never widen them, the same way the export does.

The signature does not say *who* is calling. Run the package routes in your `web` stack with `auth`
and authorize the action on the table:

```php
public function authorizeBulkAction(Request $request, int $key): bool
{
    return $request->user()->can('delete', User::class);
}
```

`authorizeBulkAction()` falls back to `authorize()`, which returns `true` by default. A refused
action answers `403`. See [Security](security.md) for the middleware, the url lifetime and tables
with constructor arguments.

## Handling in AbstractTable

When using `AbstractTable`, override `performBulkAction` for custom control:

```php
public function performBulkAction(int $key, array $ids): void
{
    match ($key) {
        0 => User::whereKey($ids)->update(['active' => true]),
        1 => User::whereKey($ids)->delete(),
        default => throw new \InvalidArgumentException("Unknown action: {$key}"),
    };
}
```

`$key` is the zero-based index of the action in the order they were registered in `configure()`.

## Keeping the Bar Visible

The bulk actions bar appears once a row is selected. `->bulkActionsAlwaysVisible()` keeps it on screen without a
selection, so users see that the table has bulk actions before they select anything:

```php
$table
    ->bulkAction('Archive', each: fn ($message) => $message->archive())
    ->bulkActionsAlwaysVisible();
```

Without a selection the bar shows 0 selected rows and its menu button is disabled; it enables as soon as a row is
selected. It works the same in the table and the grid layout. A table without bulk actions shows no bar, also with
the option on. `bulkActionsAlwaysVisible(false)` turns it off again. The payload carries `bulkActionsAlwaysVisible`
(`false` by default).

Requires `tranquil-tools/laravel-table-builder` 1.6.

## Buttons on the Bar

By default every bulk action is an item in the "Bulk actions" menu of the bar. `button: true` shows the action as a
button on the bar itself, so a frequent action takes one click:

```php
$table
    ->bulkAction('Archive', each: fn ($message) => $message->archive(), button: true)
    ->bulkAction('Delete', each: fn ($message) => $message->delete(), button: true)
    ->bulkAction('Export', each: fn ($message) => $message->export());
```

The bar is compact, with small buttons. On the left the selected count, with the presets and "Clear selection" on a line
below it. On the right, aligned to the top, the actions. When space runs out they wrap onto a next row inside their own
group, which stays next to the count while at least `16rem` is left there, never past the edge of the bar.

The count reads "2 selected". `selectionNoun(singular, plural)` on the table names the rows, so it reads "1 message
selected" or "2 messages selected". Requires `tranquil-tools/laravel-table-builder` 1.16.

```php
$table->selectionNoun(__('message'), __('messages'));
```

The buttons are disabled until a row is selected, like the menu. Actions without the flag stay in the menu, together
with "Clear selection". When every action is a button there is no menu, and "Clear selection" is a small button of its
own. Below the `md` breakpoint and on a touch screen (`pointer: coarse`) the buttons fold back into the menu, so the bar
does not overflow. Confirmations, choices and passwords work the same for a button as for a menu item.

The bar carries `data-selected-count` with the number of selected rows, so an app can style it by selection.

The payload carries `button` on every bulk action (`false` by default). Requires `tranquil-tools/laravel-table-builder`
1.15.

## Selection Presets

A selection preset is a button on the bar that selects every row on the current page that matches a condition, such as
"Select all unread":

```php
$table
    ->bulkAction('Archive', each: fn ($message) => $message->archive(), button: true)
    ->selectionPreset('Select all unread', fn (Message $message): bool => ! $message->is_seen)
    ->bulkActionsAlwaysVisible();
```

The callable gets the row, like `rowClass()`. A click replaces the selection with the matching rows of the current page
only, never rows on other pages. A preset that matches no row on the page is disabled. The presets sit on the bar, so
combine them with `bulkActionsAlwaysVisible()` to reach them with nothing selected, and they need at least one bulk
action, since a table without bulk actions has no bar.

The payload carries `selectionPresets`, a list of `key` and `label`, and every row that matches carries
`__selectionPresets`, the keys of the presets it matches. A row that already has a `__selectionPresets` value throws a
`LogicException`. Requires `tranquil-tools/laravel-table-builder` 1.15.

## Icons

A bulk action and a selection preset take `icon`, a name that resolves like a row action icon: through the
`rowActionIcons` prop or `registerRowActionIcons()` (see [Row Actions](row-actions.md#icons)).

```php
$table
    ->bulkAction('Archive', each: fn ($message) => $message->archive(), button: true, icon: 'archive')
    ->bulkAction('Delete', each: fn ($message) => $message->delete(), button: true, icon: 'trash')
    ->selectionPreset('Select all unread', fn (Message $message): bool => ! $message->is_seen, icon: 'list-checks');
```

The icon shows before the label on the button on the bar, and before the label of an action folded into the menu. An
unknown name shows no icon. The payload carries `icon` on every bulk action and selection preset (`null` without one).
Requires `tranquil-tools/laravel-table-builder` 1.16.

## Multiple Bulk Actions

```php
$table
    ->bulkAction('Activate', each: fn($u) => $u->update(['active' => true]))
    ->bulkAction('Deactivate', each: fn($u) => $u->update(['active' => false]))
    ->bulkAction('Delete', each: fn($u) => $u->delete(), confirm: 'Delete selected?');
```
