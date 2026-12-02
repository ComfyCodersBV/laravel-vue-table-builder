# Global Defaults

Static methods on `TableBuilder` let you configure defaults once in a service provider so every table inherits them.

## Where to Set

Register defaults in `AppServiceProvider::boot()` or a dedicated service provider:

```php
use TranquilTools\TableBuilder\TableBuilder;

public function boot(): void
{
    TableBuilder::defaultPerPageOptions([10, 25, 50, 100]);
    TableBuilder::defaultPerPage(25);
    TableBuilder::defaultSearchDebounce(350);
    TableBuilder::defaultResetButton(true);
    TableBuilder::defaultPaginationScroll('top');
    TableBuilder::hidePaginationWhenResourceContainsOnePage(false);
    TableBuilder::defaultColumnCanBeHidden(true);
    TableBuilder::defaultHighlightFirstColumn(false);
    TableBuilder::defaultGlobalSearch(false);
    TableBuilder::defaultSearchPlacement('inline');
    TableBuilder::defaultDensity('normal');
    TableBuilder::defaultRowActionsIconOnly(false);
    TableBuilder::defaultRowActionIcons([]);
}
```

## Reference

### Pagination

| Method                                                          | Default             | Description                                                  |
|-----------------------------------------------------------------|---------------------|--------------------------------------------------------------|
| `TableBuilder::defaultPerPageOptions(array)`                    | `[10, 25, 50, 100]` | Available per-page options for every table                   |
| `TableBuilder::defaultPerPage(int)`                             | `25`                | Default items per page when no `?perPage` query param is set |
| `TableBuilder::hidePaginationWhenResourceContainsOnePage(bool)` | `false`             | Hide pagination controls when all results fit on one page    |
| `TableBuilder::defaultPaginationScroll(string)`                 | `'top'`             | Scroll to `'top'` on page change, or `''` for no scroll      |

### Search

| Method                                             | Default | Description                                                                 |
|----------------------------------------------------|---------|-----------------------------------------------------------------------------|
| `TableBuilder::defaultSearchDebounce(int $ms)`     | `350`   | Milliseconds to debounce search input changes                               |
| `TableBuilder::defaultGlobalSearch(string\|false)` | `false` | Enable global search on all tables with an optional label; `false` disables |
| `TableBuilder::defaultSearchPlacement(string)`     | `'inline'` | `'above'` puts the global search on its own row above the other controls |

### Columns

| Method                                            | Default | Description                                                         |
|---------------------------------------------------|---------|---------------------------------------------------------------------|
| `TableBuilder::defaultColumnCanBeHidden(bool)`    | `true`  | Whether columns are toggleable by default                           |
| `TableBuilder::defaultHighlightFirstColumn(bool)` | `false` | Highlight the first column on all tables                            |

Both are read when a column is registered, so set them before any table is built. An explicit `canBeHidden:` or
`highlight:` on a column always wins.

### Row Actions

| Method                                                | Default | Description                                                                                  |
|-------------------------------------------------------|---------|----------------------------------------------------------------------------------------------|
| `TableBuilder::defaultRowActionsIconOnly(bool)`       | `false` | Render every row action that has an icon as an icon-only button                              |
| `TableBuilder::defaultRowActionIcons(array $icons)`   | `[]`    | Icon per action key for actions without one; no argument gives `edit` → `pencil`, `delete` → `trash-2` |

See [Row Actions](row-actions.md#one-switch-for-the-whole-app).

### UI

| Method                                   | Default    | Description                                                                      |
|------------------------------------------|------------|----------------------------------------------------------------------------------|
| `TableBuilder::defaultResetButton(bool)` | `true`     | Show a reset button when any filter/search/sort is active                        |
| `TableBuilder::defaultDensity(string)`   | `'normal'` | `'compact'` renders smaller cells, headers and row action buttons on every table |

A table's own `density()` wins over the default. See [Vue Component](vue-component.md#density).

## Per-Table Overrides

Any default can be overridden on an individual table:

```php
public function configure(TableBuilder $table): void
{
    $table
        ->perPageOptions([5, 10, 25])   // override per-page options
        ->withoutGlobalSearch()          // remove global search for this table
        ->name('orders');
}
```

## Reading Defaults

```php
TableBuilder::getDefaultPerPage();          // int
TableBuilder::getDefaultSearchDebounce();   // int
TableBuilder::getDefaultResetButton();      // bool
TableBuilder::getDefaultPaginationScroll(); // string
TableBuilder::hidesPaginationWhenResourceContainsOnePage(); // bool
```
