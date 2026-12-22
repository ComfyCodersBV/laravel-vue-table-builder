# Laravel Vue TableBuilder

A Laravel package for building server-driven, interactive data tables with an Inertia.js + Vue 3 frontend. Define your
table once in PHP - columns, filters, search, sorting, pagination, and bulk actions are all handled automatically.

## Key Features

- **Server-driven** - all filtering, sorting, and pagination handled in PHP
- **Inertia.js integration** - seamless SPA experience without custom AJAX code
- **Column visibility** - users can show/hide columns via a dropdown
- **Filters** - select, free text, date, date range, number and callback-based filters
- **Row actions** - per-row buttons defined in PHP, hidden or disabled per row, with a confirm question and an icon per row or as icon-only buttons, including file downloads, links that open in a new tab and Inertia visit options, guarded against double clicks
- **Grid layout** - render the rows as responsive tiles, with an optional list/grid switch kept in the url
- **Spreadsheet layout** - edit the table like a spreadsheet: a cell cursor, keyboard navigation, copy and paste of ranges saved in one validated request
- **Totals** - a footer row with sums, averages or your own aggregates over the filtered rows
- **CSV export** - a streamed, spreadsheet-safe export of the filtered and sorted rows
- **Reordering** - drag rows into a new order that the package stores itself
- **Inline editing** - change a cell in place with a text, select, number, checkbox or toggle editor that the package validates and stores
- **Empty states** - own texts for an empty and for a filtered table, or an `#empty` slot
- **Global & per-column search** - with configurable wildcard modes
- **Power search** - `key:value` tokens such as `status:blocked logins:>2000` in the global search, with a syntax popover and suggestions while typing
- **Bulk actions** - with optional confirmation dialogs and password prompts, and Shift-click to select a range of rows
- **Row links & modals** - make any row clickable, and reachable with Tab and Enter
- **Slots** - override any cell, add a row action column or extra toolbar controls
- **HTTP transport** - point a table at an API instead of the current Inertia page
- **TypeScript support** - full type definitions included

## Quick Example

**Table class** (`app/Tables/UsersTable.php`):

```php
class UsersTable extends AbstractTable
{
    public function for(): Builder
    {
        return User::query();
    }

    public function configure(TableBuilder $table)
    {
        $table
            ->column('id', 'ID', canBeHidden: false, sortable: true)
            ->column('name', 'Name', sortable: true)
            ->column('email', 'Email', sortable: true)
            ->column('company.name', 'Company')
            ->selectFilter('status', ['active' => 'Active', 'inactive' => 'Inactive'])
            ->withGlobalSearch(columns: ['name', 'email'])
            ->bulkAction('Delete', each: fn($user) => $user->delete(), confirm: 'Delete selected users?')
            ->rowLink(fn($user) => route('users.show', $user))
            ->paginate(15)
            ->defaultSort('name');
    }
}
```

**Controller**:

```php
public function index()
{
    return Inertia::render('Users/Index', [
        'table' => UsersTable::build(),
    ]);
}
```

**Vue page**:

```vue
<script setup lang="ts">
import { TableBuilder } from '@/components'
import type { TableData } from '@/types/table-builder'

defineProps<{ table: TableData }>()
</script>

<template>
  <TableBuilder :table="table" />
</template>
```

## How It Works

1. Define a table class extending `AbstractTable`
2. Pass its output to Inertia via `TableBuilder::build()` or `UsersTable::build()`
3. Render `<TableBuilder :table="table" />` in your Vue page
4. All user interactions (sort, filter, search, page) use Inertia visits that replace the history entry (`history="push"` adds one per change) - no manual AJAX

## Next Steps

- [Installation](installation.md)
- [Table Classes](table-classes.md)
- [Columns](columns.md)
