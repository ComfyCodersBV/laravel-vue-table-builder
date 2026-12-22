# Pagination

The package supports three pagination strategies, all handled by Laravel's built-in paginators.

## Strategies

### Length-Aware Pagination (default)

Shows total results count and page links. Requires a `COUNT(*)` query.

```php
$table->paginate(15); // 15 per page
$table->paginate();   // uses default_per_page from config (25)
```

### Simple Pagination

No total count, so the component renders no pagination controls. Faster for large datasets.

```php
$table->simplePaginate(15);
```

### Cursor Pagination

Cursor-based navigation. Efficient for very large tables where offset pagination is slow.

```php
$table->cursorPaginate(15);
```

### No Pagination

Fetch all results without pagination:

```php
$table->noPagination();
```

## Per Page Options

A per-page size dropdown is shown automatically in the pagination footer. Configure the available options per table:

```php
$table->perPageOptions([10, 25, 50, 100]);
```

The current `perPage` value from the query string (`?perPage=25`) is applied automatically - values not in the options
list are ignored.

The default per-page size and available options can be set globally via the config file (
`config/table-builder.php`):

```php
return [
    'default_per_page' => 25,
    'per_page_options' => [
        10,
        25,
        50,
        100,
    ],
];
```

Or in a service provider:

```php
TableBuilder::defaultPerPageOptions([10, 25, 50, 100]);
TableBuilder::defaultPerPage(25);
```

## Query Parameters

| Param     | Description                                               |
|-----------|-----------------------------------------------------------|
| `page`    | Current page number                                       |
| `perPage` | Items per page (must match one of the configured options) |

Every table is namespaced by its `name`, so its parameters are prefixed: `?users_page=2&users_perPage=30`. 
When using a table class the name is derived automatically from the class name (see [Table Classes](table-classes.md#multiple-tables-on-one-page)), so multiple tables on one page never share `page`/`perPage`.

## Position

The controls render below the table. Move or duplicate them with the `paginationPosition` prop:

```vue

<TableBuilder :table="table" pagination-position="both"/>
```

`top` and `both` render a compact version next to the column selector, without the surrounding
space-between layout.

## Hide Pagination on Single Page

The pagination, with the number of results and the per-page selector, also shows when all results fit on a single page.
Without results it is hidden. A table with `simplePaginate()` or `cursorPaginate()` has no total, so it shows no
pagination controls. Hide the pagination on a single page with:

```php
TableBuilder::hidePaginationWhenResourceContainsOnePage(true);
```

It needs `tranquil-tools/laravel-table-builder` 1.24.

## Pagination Scroll Behavior

Control whether the page scrolls to the top after navigating to a new page:

```php
TableBuilder::defaultPaginationScroll('top');  // scroll to top (default)
TableBuilder::defaultPaginationScroll('');     // no scroll
```

## Helper Methods

These can be called after `loadResource()` on the PHP side if needed:

```php
$table->perPage();           // first configured per-page option (int)
$table->totalOnThisPage();   // count of items on current page
$table->totalOnAllPages();   // total result count (paginated) or total items
$table->page();              // current page number
$table->isEmpty();           // true if no results
$table->isNotEmpty();        // true if has results
```

> **Note:** `perPage()` returns the first entry of `perPageOptions`, not the page size the paginator actually used. Read
> `toArray()['pagination']['per_page']` for that.

## Collection Resources

When passing a `Collection` or plain array (not a query builder), call `paginate()` on the resource itself before
passing it to the table:

```php
$items = collect([...])->paginate(15); // Laravel macro or custom

$table = TableBuilder::for($items)
    ->column('name', 'Name');
```

Note: filtering and searching on collection resources uses in-memory PHP filtering, not database queries.
