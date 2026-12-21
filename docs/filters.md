# Filters

Filters render above the table in a dropdown. A select filter renders as a dropdown, a `multiple` select filter
as a list of checkboxes, a text filter as an input, a date filter as a date input, a date range filter as two and a number filter as a min and a max input. The active value is applied to the query automatically.

## Select Filter

A standard dropdown filter applied directly as a WHERE clause on the column matching `$key`:

```php
$table->selectFilter(
    key: 'status',
    options: [
        'active' => 'Active',
        'inactive' => 'Inactive',
        'pending' => 'Pending',
    ],
);
```

### Signature

```php
selectFilter(
    string $key,
    array $options,
    ?string $label = null,
    ?string $defaultValue = null,
    bool $noFilterOption = true,
    ?string $noFilterOptionLabel = null,
    bool $multiple = false,
    array $presets = [],
): self
```

### Parameters

| Parameter             | Type           | Default       | Description                                                        |
|-----------------------|----------------|---------------|--------------------------------------------------------------------|
| `key`                 | `string`       | -             | Column name to filter on; also the query param key (`filter[key]`) |
| `options`             | `array`        | -             | Associative array of `value => label`, shown in the order you give |
| `label`               | `string\|null` | auto from key | Label shown above the dropdown                                     |
| `defaultValue`        | `string\|null` | `null`        | Pre-selected value                                                 |
| `noFilterOption`      | `bool`         | `true`        | Show a "show all" option at the top                                |
| `noFilterOptionLabel` | `string\|null` | `'-'`         | Label for the "show all" option                                    |
| `multiple`            | `bool`         | `false`       | Let the user pick several values, see below                        |
| `presets`             | `array`        | `[]`          | Quick choices of a `multiple` filter, see [Presets](#presets)      |

### Several Values

With `multiple: true` the filter renders as a field that looks like the other select filters. A click opens a list
right below it, as wide as the field, with a checkbox per option. The "show all" option is left out of that list. The
field shows the selected labels separated by commas, cut off with an ellipsis when they do not fit, and the "show all"
label when nothing is selected. Ticking or unticking an option applies the filter straight away, as one comma separated
value in the order of the options, and keeps the list open:

```php
$table->selectFilter('status', TicketStatus::options(), defaultValue: 'open,in_progress', multiple: true);
// ?filter[status]=open,in_progress
```

Unticking the last option removes the filter from the query, so a `defaultValue` applies again. Values in the current
filter value that are not among the options are dropped on the next tick. The list opens on a click or tap and with
Enter, Space or the down arrow key. The arrow keys, Home and End move through the options, Space or Enter ticks one and
Escape closes the list without closing the filter panel, and Tab closes it and moves the focus on. `o` selects only the
active option and Delete or Backspace clears every value. The field is a button with `aria-expanded`, the list a
`listbox` with `aria-multiselectable`.

Each option has an "Only" action, shown on hover and on the active option, and always on touch screens, that selects
just that option. "Clear all" under the list removes every value; it is disabled while nothing is selected. Both
apply straight away and keep the list open.

Option keys of a `multiple` filter cannot contain a comma: `tranquil-tools/laravel-table-builder` rejects them, since
the comma separates the values. Requires `tranquil-tools/laravel-table-builder` 1.17.

### Presets

A `multiple` filter takes `presets`, an ordered map of label to option values. The presets render as a segmented group
at the start of the table toolbar, before the filter button, in the same style as a [toggle filter](#toggle-filters). A
click on a segment sets the filter to exactly those values, through the same query string or HTTP request as ticking
options, so the page resets and the url is replaced. The segment whose values equal the current selection, in any
order, is active, with `aria-pressed="true"`. A click on the active segment switches it off: it clears the filter like
"Clear all" in the list of the filter, so `filter[key]` is removed from the query string, or sent as absent over HTTP,
and the server default applies. When the selection matches no preset, no segment is active. The segments are disabled
while the table loads. When more than one filter of the table has presets, each segment starts with the label of its
filter, such as "Status: Action needed". Each segment carries the labels of the options it selects, in the order of
the preset and separated by commas, such as "Requested, Option, Confirmed": as its `title`, shown on hover, and through
`aria-describedby` in visually hidden text, so a screen reader reads it when the segment gets focus. To pick a single
value, use the "Only" action in the list of the filter, which stays in the filter dropdown.

```php
$table->selectFilter('status', TicketStatus::options(), multiple: true, presets: [
    'Action needed' => [7, 5, 6],
    'All open' => [1, 2, 3],
]);
```

A preset needs a label and at least one value, and every value must be one of the option keys.
`tranquil-tools/laravel-table-builder` throws an `InvalidArgumentException` for anything else, and for presets on a
filter without `multiple: true`, so a typo fails where the table is defined. Duplicate values are dropped. Requires
`tranquil-tools/laravel-table-builder` 1.18.

## Text Filter

A free text input applied as a `LIKE '%value%'` clause on the column matching `$key`:

```php
$table->textFilter(key: 'name', label: 'Name');
```

### Signature

```php
textFilter(
    string $key,
    ?string $label = null,
    ?string $defaultValue = null,
): self
```

### Parameters

| Parameter      | Type           | Default       | Description                                                        |
|----------------|----------------|---------------|--------------------------------------------------------------------|
| `key`          | `string`       | -             | Column name to filter on; also the query param key (`filter[key]`) |
| `label`        | `string\|null` | auto from key | Label shown above the input                                        |
| `defaultValue` | `string\|null` | `null`        | Pre-filled value                                                   |

Typing is debounced by 350ms. The value is matched case insensitively and is never split into
separate terms, so `de la` matches `Vincent de la Cruz` as one phrase. Select and callback filters
keep matching exactly and case sensitively.

## Callback Filter

A filter where you control the WHERE logic via a callback. Useful for filters that don't map 1:1 to a column name:

```php
$table->callbackFilter(
    key: 'verified',
    options: [
        '1' => 'Verified',
        '0' => 'Unverified',
    ],
    callback: function ($query, string $value) {
        $query->where('email_verified_at', $value === '1' ? '!=' : '=', null);
    },
);
```

### Signature

```php
callbackFilter(
    string $key,
    array $options,
    callable $callback,
    ?string $label = null,
    ?string $defaultValue = null,
    bool $noFilterOption = true,
    ?string $noFilterOptionLabel = null,
    bool $multiple = false,
    array $presets = [],
    bool $pinned = false,
    string|bool $searchKey = true,
    ?callable $validateUsing = null,
    ?callable $applyUsing = null,
): self
```

`validateUsing` and `applyUsing` only matter for [Power Search](power-search.md#callback-filters): they validate and apply
a `key:value` token typed in the global search.

The `$callback` receives:

1. `$query` - the Eloquent query builder
2. `$value` - the selected option value, comma separated for a `multiple` filter
3. `$values` - for a `multiple` filter only, the selected values that are among the options, as a list

With `multiple: true` it renders like a [multiple select filter](#several-values) and takes [presets](#presets) too.

## Date Filter

A date input applied as `whereDate(column, value)`:

```php
$table->dateFilter('created_at', label: 'Created on');
```

## Date Range Filter

Two date inputs, from and to, both inclusive. Either end may stay empty:

```php
$table->dateRangeFilter('period', label: 'Starts between', column: 'starts_at');
```

### Signatures

```php
dateFilter(
    string $key,
    ?string $label = null,
    ?string $defaultValue = null,
    ?string $column = null,
    ?string $timezone = null,
    ?bool $dateOnly = null,
): self

dateRangeFilter(
    string $key,
    ?string $label = null,
    ?string $defaultFrom = null,
    ?string $defaultTo = null,
    ?string $column = null,
    ?string $endColumn = null,
    ?string $timezone = null,
    array $presets = [],
    ?string $defaultPreset = null,
    ?bool $dateOnly = null,
): self
```

`column` defaults to `key`, so the query parameter can have a different name than the column.
Dates are `Y-m-d`; anything else is ignored. A range travels as one value, `from..to`:

```
?filter[period]=2026-10-01..2026-10-31
?filter[period]=2026-10-01..
?filter[period]=..2026-10-31
```

Without `timezone`, `endColumn` or presets the filter compares the date part as stored with
`whereDate`, from and to inclusive.

### Date Only Columns

A `date` column has no time, so comparing it with a moment gives a different answer per database.
Mark it as date only and the filter compares it by day, on MySQL, PostgreSQL and SQLite alike:

```php
$table->dateRangeFilter('released', column: 'released_on', presets: ['upcoming', 'past'], dateOnly: true);
```

Without `dateOnly`, a column the Eloquent model casts as `date` or `immutable_date` is date only by
itself, also when you qualify it with the model's table (`products.released_on`). A plain
`DB::table()` query has no casts, so pass `dateOnly: true` there. `dateOnly: false` overrides the
cast.

On a date only column the days are taken in the display timezone and never converted to UTC, `upcoming`
counts today, `past` leaves today out, and the bounds of a custom preset are cut to the start of
their day. `dateOnly` applies to the `endColumn` as well: a record whose end date is the first day
of the range matches. This needs `tranquil-tools/laravel-table-builder` 1.12.0.

### Display Timezone

A datetime column is usually stored in the application timezone (UTC), while users pick dates in
their own. With `timezone` the picked dates are days in that timezone: the range runs from the start
of the first day up to (not including) the start of the day after the last one, converted to
`config('app.timezone')` before it is compared.

```php
$table->dateRangeFilter('period', column: 'starts_at', timezone: 'Europe/Amsterdam');
```

On 11 October a booking stored as `2026-10-10 22:30:00` UTC (00:30 in Amsterdam) now counts as the
11th. Set it once for every date filter in the config:

```php
// config/table-builder.php
'display_timezone' => 'Europe/Amsterdam',
```

### Overlapping Periods

Records with a start and an end, such as bookings, match when their period overlaps the range. Pass
the end column as `endColumn`:

```php
$table->dateRangeFilter('period', column: 'starts_at', endColumn: 'ends_at');
```

A record matches when it starts before the end of the range and ends after its start. The end is
exclusive, so a booking that ends at midnight on the first day of the range does not match, and a
`null` end counts as open-ended. Either end of the range may stay empty: `2026-10-06..` finds
everything that has not ended before the 6th.

### Presets

Offer common periods in a dropdown next to the custom range:

```php
use TranquilTools\TableBuilder\Components\DateRangePreset;

$table->dateRangeFilter(
    'period',
    column: 'starts_at',
    endColumn: 'ends_at',
    presets: [
        'upcoming',
        'this_week',
        'this_month',
        'past' => 'Earlier',
        'last_30_days' => fn (CarbonImmutable $now) => [$now->subDays(30)->startOfDay(), $now],
        DateRangePreset::make('season', 'This season', fn (CarbonImmutable $now) => [$now->startOfYear()->addMonths(3), $now->startOfYear()->addMonths(9)]),
    ],
    defaultPreset: 'upcoming',
);
```

| Built-in key   | Range                                   |
|----------------|-----------------------------------------|
| `today`        | today                                   |
| `upcoming`     | from now on (from today on a date only column) |
| `past`         | until now (before today on a date only column) |
| `this_week`    | this week, from Carbon's `startOfWeek()`  |
| `last_week`    | the week before                         |
| `next_week`    | the week after                          |
| `this_month`   | this calendar month                     |
| `last_month`   | the month before                        |
| `next_month`   | the month after                         |
| `this_year`    | this calendar year                      |

A list entry is a built-in key with its translated label, a `key => label` pair renames a built-in, a
`key => callback` pair or a `DateRangePreset` adds your own. A callback receives the current time in
the display timezone and returns `[$from, $until]`: Carbon instances where `$until` is exclusive and
`null` leaves that end open.

The selected preset travels as its key, `?filter[period]=this_week`, so it is evaluated when the page
loads and a bookmarked link keeps meaning "this week". `defaultPreset` applies a preset when the
query has no value. Choosing "Any time" in the dropdown sends an empty range, `..`, which clears the
filter without bringing the default back. "Custom range" shows the two date inputs.

`upcoming` and `past` compare with the current time, or with today's date on a date only column. With an end column, `upcoming` keeps records
that are still running and `past` keeps records that have started.

Date filters are applied to query tables only, like the other filters.

## Number Filter

Two number inputs, min and max, both inclusive. Either end may stay empty. The filter applies after typing stops, like
a text filter:

```php
$table->numberFilter('logins', label: 'Logins', column: 'login_count');
```

```php
numberFilter(
    string $key,
    ?string $label = null,
    ?string $column = null,
    ?string $defaultValue = null,
    bool $pinned = false,
    string|bool $searchKey = true,
): self
```

`column` defaults to `key`. A range travels as one value, `min..max`, and a single number matches exactly. Decimals
take a dot, and a bound that is not a number is ignored:

```
?filter[logins]=10..50
?filter[logins]=10..
?filter[logins]=..50
?filter[logins]=42
```

The inputs are labelled with the translations `filters.min` and `filters.max`. A pinned number filter shows both inputs
in the toolbar. It needs `tranquil-tools/laravel-table-builder` 1.23.

## Query Parameter

Active filters are stored as `filter[key]=value`:

```
?filter[status]=active&filter[verified]=1
```

For named tables: `?users_filter[status]=active`. A Table class gets its name from the class, so
`BookingTable` uses `?booking_filter[...]`.

### Custom Query Keys

Choose the parameter name of filters and search yourself:

```php
$table->filterQueryKey('filter');   // ?filter[status]=active
$table->filterQueryKey('f');        // ?f[status]=active
```

Or replace the prefix of every parameter (sort, filter, page, perPage and columns) at once:

```php
$table->queryPrefix('b');    // ?b_sort=name&b_filter[status]=active&b_page=2
$table->queryPrefix('');     // ?sort=name&filter[status]=active&page=2
```

`filterQueryKey` wins over `queryPrefix` for filters. The resolved keys are sent to the component
as `queryKeys`, so the Vue side always writes the parameters the server reads. Keep the keys
unique when one page shows several tables.

## Default Value

Pre-select a filter value on first load:

```php
$table->selectFilter('status', ['active' => 'Active', 'inactive' => 'Inactive'], defaultValue: 'active');
```

## Multiple Filters

Chain as many filters as needed:

```php
$table
    ->selectFilter('status', ['active' => 'Active', 'inactive' => 'Inactive'])
    ->selectFilter('role', Role::pluck('name', 'id')->toArray())
    ->callbackFilter('has_orders', ['1' => 'Has orders', '0' => 'No orders'], function ($query, $value) {
        $value === '1'
            ? $query->has('orders')
            : $query->doesntHave('orders');
    });
```

## Search Keys

Every filter builder takes `searchKey`, the key of the filter in [Power Search](power-search.md), such as
`status:blocked` in the global search. It is the filter key by default, a string renames it and `false` leaves the
filter out of the syntax. It only matters for a table with `withGlobalSearch(syntax: true)`.

```php
$table->selectFilter('status_id', StatusOption::list(), searchKey: 'status');
```

## Pinned Filters

Every filter builder takes `pinned: true`: `selectFilter()`, `callbackFilter()`, `textFilter()`, `dateFilter()` and
`dateRangeFilter()`. A pinned filter renders in the toolbar, after the filter button and before the search, with its
label and the same control it has in the filter dropdown: a select, the list of checkboxes of a `multiple` filter with
its "Only" and "Clear all" actions, a text input or date inputs. A pinned text filter shows no placeholder next to its
label, and a pinned date range filter puts its preset select and date inputs on one row that wraps when needed. It is left out of the dropdown, and when every filter
is pinned the filter button is hidden. A pinned filter applies its value the same way, through the query string or the
HTTP transport. On narrow screens the pinned filters wrap onto their own line at full width.

```php
$table
    ->selectFilter('status', TicketStatus::options(), multiple: true, pinned: true)
    ->selectFilter('company', Company::options());   // stays in the filter dropdown
```

Requires `tranquil-tools/laravel-table-builder` 1.19.

## Toggle Filters

`toggleFilter()` offers a choice between a few options of which exactly one is always active, such as "Mine" and
"Everyone". It renders as a segmented group at the start of the toolbar, before the filter button: a light grey track
with a button per option, the active one white and bold. The group has `role="group"` and the filter label as its
`aria-label`, and each button has `aria-pressed`. A toggle filter is never in the filter dropdown, and its value does
not count as an active filter for the [empty state](empty-state.md).

```php
$table->toggleFilter('scope', ['mine' => 'Mine', 'all' => 'Everyone'], function (Builder $query, string $value) {
    $query->when($value === 'mine', fn (Builder $query) => $query->whereBelongsTo(auth()->user()));
}, defaultValue: 'mine');
```

A click on another option applies it through the same query string or HTTP request as other filters, so the page
resets and the url is replaced. A click on the active option changes nothing. The buttons are disabled while the table
loads. Several toggle filters each get their own group, in the order they are defined. On narrow screens the toolbar
wraps and each group takes a line of its own.

When the payload carries `defaultValue`, choosing the default option removes the filter from the query string instead
of setting it, so the url stays clean. Over HTTP the filter is sent as absent. The default option stays highlighted.
Without `defaultValue` the chosen value is always set.

Requires `tranquil-tools/laravel-table-builder` 1.20.1.

## Checking Filter State

```php
$table->hasFilters();         // true if any filters are defined
$table->hasFiltersEnabled();  // true if any filter has an active value
```
