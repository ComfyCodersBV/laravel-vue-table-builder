# Power Search

The global search can read `key:value` tokens, so a user narrows the table by typing instead of opening the filter
dropdown:

```
status:blocked country:nl,be -admin:yes logins:>2000 joined:>=2026-01-01 john
```

Turn it on per table with `syntax: true`. Without it the global search works as before:

```php
$table
    ->withGlobalSearch(columns: ['name', 'email'], syntax: true)
    ->selectFilter('status', UserStatus::options(), multiple: true)
    ->selectFilter('country', Country::options(), multiple: true)
    ->toggleFilter('admin', ['all' => 'All', 'yes' => 'Yes', 'no' => 'No'], fn ($query, string $value) => match ($value) {
        'yes' => $query->where('is_admin', true),
        'no' => $query->where('is_admin', false),
        default => $query,
    })
    ->numberFilter('logins', column: 'login_count')
    ->dateFilter('joined', column: 'created_at');
```

It needs `tranquil-tools/laravel-table-builder` 1.23.

## Syntax

| Token                 | Meaning                                                      |
|-----------------------|--------------------------------------------------------------|
| `status:blocked`      | The filter `status` with the value `blocked`                 |
| `country:nl,be`       | Either value                                                 |
| `-status:active`      | Excludes the value                                           |
| `company:"Acme, Inc"` | Quotes keep spaces and commas in a value                     |
| `logins:>2000`        | `>`, `>=`, `<`, `<=`, `=` and `10..50` on a number filter    |
| `joined:>=2026-01-01` | The same operators and ranges on a date filter, with `today` and `yesterday` |
| `john`                | Anything else is free text for the normal global search      |

- Tokens combine with AND, also the same key twice: `status:open status:blocked` finds nothing.
- The free text goes to the columns of the global search, through `normalize` when it is set. A quoted term such as
  `"status:open"` or a time like `10:30` stays free text.
- Tokens work next to the filter dropdowns and toggles: both apply. The dropdowns do not change when a token is typed.
- The search term stays in `filter[global]`, so a refresh, the back button and a shared link keep it.

## Which Keys Exist

Only filters are searchable, never other columns. A filter is searchable under its `searchKey`, by default its key.
Every filter builder takes `searchKey`:

```php
$table->selectFilter('status_id', StatusOption::list(), searchKey: 'status'); // status:open
$table->textFilter('internal_note', searchKey: false);                       // not searchable
```

A key holds letters, digits, underscores and dots and starts with a letter or an underscore. Anything else throws an
`InvalidArgumentException`.

| Filter                         | A value matches                                                             |
|--------------------------------|-----------------------------------------------------------------------------|
| `selectFilter()`               | An option key or label, case-insensitive. Applied like the filter (`=`, or `whereHas` on a relation key) |
| `toggleFilter()`               | An option key or label, applied through the callback of the filter          |
| `callbackFilter()`             | An option key or label, or what `validateUsing` accepts, see below          |
| `textFilter()`                 | Anything, with `LIKE %value%` like the filter                               |
| `numberFilter()`               | `42`, `=42`, `>`, `>=`, `<`, `<=` and `a..b`, with a dot for decimals       |
| `dateFilter()`, `dateRangeFilter()` | An ISO date, `today` or `yesterday` in the timezone of the filter, with the same operators and `a..b`. `dateOnly`, `timezone` and `endColumn` work as in the filter |

## Excluding

A minus excludes. An excluded select, text, number or date token keeps the rows where the column is `NULL`, so
`-status:active` also shows users without a status. An excluded relation key keeps the rows without a matching related
row. An excluded toggle or callback token wraps the callback in `whereNot`.

## Callback Filters

A callback filter takes two hooks for the syntax:

```php
$table->callbackFilter(
    'company',
    [],
    fn ($query, string $value) => $query->where('company', 'like', "%{$value}%"),
    validateUsing: fn (string $value): bool|string => preg_match('/^#\d+$/', $value) === 1 ? true : 'Use # and a number, such as #31.',
    applyUsing: fn ($query, string $value, bool $negated) => $query->where('id', $negated ? '!=' : '=', (int) ltrim($value, '#')),
);
```

- `validateUsing(string $value)` decides on a value that is not one of the options. Return `true` to accept it, a
  string to show as the notice, or `false` for a generic notice.
- `applyUsing($query, string $value, bool $negated)` replaces the callback for tokens. A list calls it once per value,
  joined with OR, and an excluded list joins the excluded values with AND.
- Without `applyUsing` a token calls the callback in a nested `where`, or a `whereNot` when excluded. A callback filter
  without options and without `validateUsing` accepts any value.

## Invalid Tokens

A token with an unknown key, an unknown option, or a number or date that does not parse is ignored. The rest of the
search still applies, and a notice shows under the search, with the closest key or option when one is near:

```
Unknown value "blokced" for Status. Did you mean "blocked"?
```

A key without a value, such as `status:` while typing, is ignored without a notice. The notices use the translations
under `search_syntax` and travel in `searchSyntax.notices` of the payload.

## In the Browser

- A `?` button in the search opens a popover with the searchable filters, an example token or two per filter, built
  from its options and type, and tips for a minus, quotes and lists. It uses the reka-ui `Popover`.
- While typing, a list suggests keys (`sta` → `status:`) and, after the colon, the options of that key, or `today` and
  `yesterday` for a date. Arrow keys move through the list, Enter picks the highlighted suggestion, Tab picks the
  highlighted or the first one, Escape closes it, and a click picks one as well. The input is a `combobox` with
  `aria-activedescendant`, and the list a `listbox`.
- The notices show under the search in a polite live region, linked to the input with `aria-describedby`.
- `setSearch(term)` on the template ref sets the search and sends it like typing does, see
  [Exposed Methods](vue-component.md#exposed-methods).

## Where It Applies

The tokens apply to tables built on an Eloquent query or a `DB::table()` query, also for exports, totals and bulk actions
on "all results". On a `Collection` resource only the free text searches, as filters are not applied there either. A
Spatie `QueryBuilder` applies its own filters and search, so the package applies no tokens on it. `parsedSearch()` on the
table returns the resolved tokens, the free text and the notices of the current request, for a table that applies them
itself.
