# Laravel Vue TableBuilder - Usage Guide

## Installation

### 1. Install the package

```bash
composer require tranquil-tools/laravel-vue-table-builder
```

### 2. Install NPM dependencies

```bash
npm install
```

The required dependencies are already listed in package.json.

### 3. Import CSS

Import the CSS in your main app file:

```js
// resources/js/app.js or app.ts
import '../css/app.css'
```

### 4. Configure path aliases

Make sure your build tool (Vite/Webpack) is configured with the `@` alias pointing to `resources/js`:

```js
// vite.config.js
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { resolve } from 'path'

export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      '@': resolve(__dirname, 'resources/js'),
    },
  },
})
```

## Basic Usage

### Backend (Laravel)

Create a table class extending `AbstractTable`:

```php
<?php

namespace App\Tables;

use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use TranquilTools\TableBuilder\AbstractTable;
use TranquilTools\TableBuilder\TableBuilder;

class UsersTable extends AbstractTable
{
    public function for(): Builder
    {
        return User::query();
    }

    public function configure(TableBuilder $table)
    {
        $table
            ->column('id', 'ID')
            ->column('name', 'Name', sortable: true)
            ->column('email', 'Email', sortable: true)
            ->column('created_at', 'Created', sortable: true)
            ->paginate(15);
    }
}
```

In your controller:

```php
<?php

namespace App\Http\Controllers;

use App\Tables\UsersTable;
use Inertia\Inertia;

class UserController extends Controller
{
    public function index()
    {
        return Inertia::render('Users/Index', [
            'table' => UsersTable::build(),
        ]);
    }
}
```

### Frontend (Vue)

```vue
<script setup lang="ts">
import { Head } from '@inertiajs/vue3'
import { TableBuilder } from '@/components'
import type { TableData } from '@/types/table-builder'

defineProps<{
  table: TableData
}>()
</script>

<template>
  <Head title="Users" />
  
  <div class="container mx-auto py-10">
    <h1 class="text-2xl font-bold mb-6">Users</h1>
    <TableBuilder :table="table" />
  </div>
</template>
```

## Advanced Usage

### Nested Relationships

Access nested relationships using dot notation:

```php
$table
    ->column('id', 'ID')
    ->column('name', 'Name', sortable: true)
    ->column('company.name', 'Company', sortable: true)
    ->column('company.address.city', 'City');
```

### Custom Column Classes

Add custom CSS classes to columns:

```php
$table
    ->column('id', 'ID', classes: 'w-20')
    ->column('name', 'Name', headerClasses: 'bg-blue-100')
    ->column('email', 'Email', hideBelow: 'md');
```

`classes` reach the body cells, `headerClasses` the header cell, and `hideBelow` hides the header and the cells below
a breakpoint. See [docs/columns.md](docs/columns.md).

### Row Actions

Buttons per row, defined in PHP and rendered without an `#actions` slot. Hidden actions are not sent
to the browser, disabled ones show their reason as a tooltip:

```php
$table
    ->rowAction('Edit', url: fn (Room $room) => route('rooms.edit', $room))
    ->rowAction('Delete', url: fn (Room $room) => route('rooms.destroy', $room), method: 'delete',
        confirm: 'Delete this room?', variant: 'destructive',
        visible: fn (Room $room) => $user->can('delete', $room),
        disabled: fn (Room $room) => $room->units_count > 0 ? 'The room still has units' : false);
```

`confirm` also takes a callback that gets the row, for a question that names it:
`confirm: fn (Room $room) => "Delete {$room->name}?"`. `icon: 'pencil'` shows a registered icon before the label,
and `iconOnly: true` (or `rowActionsIconOnly()` on the table, or `TableBuilder::defaultRowActionsIconOnly()` for the
app) shows only the icon with the label as tooltip. `newTab: true` opens a `get` action in a new tab as a plain link,
also for a page outside the Inertia app. `replace`, `preserveState`, `preserveScroll` and `only` are passed to the
Inertia visit of the action, for example to open a dialog through a query parameter without a new history entry.
While an action runs, the row actions of the table are disabled and the clicked button shows a spinner, so a double
click sends one request.

See [docs/row-actions.md](docs/row-actions.md).

### Bulk Actions Bar

```php
$table->bulkAction('Archive', each: fn (Room $room) => $room->archive())
    ->bulkActionsAlwaysVisible();
```

The bulk actions bar shows once a row is selected. `bulkActionsAlwaysVisible()` keeps it visible with 0 selected and
the menu disabled until a row is selected. See [docs/bulk-actions.md](docs/bulk-actions.md#keeping-the-bar-visible).

```php
$table->bulkAction('Archive', each: fn (Room $room) => $room->archive(), button: true)
    ->selectionPreset('Select all archived', fn (Room $room): bool => $room->archived)
    ->bulkActionsAlwaysVisible();
```

`button: true` shows an action as a button on the bar instead of in the menu; on a narrow or touch screen it folds
back into the menu. `selectionPreset()` adds a button that selects the matching rows of the current page. Both take
`icon`, resolved like a row action icon. See
[docs/bulk-actions.md](docs/bulk-actions.md#buttons-on-the-bar).

### Grid Layout

```php
$table->grid()->layoutToggle();
```

Renders the rows as tiles, with a list/grid switch kept in the url. `$table->gridBelow('md')` renders tiles on small
screens and the table from `md`, without a switch. See [docs/grid-layout.md](docs/grid-layout.md).

### Spreadsheet Layout

```php
$table->layoutToggle(['table', 'spreadsheet'])->stickyFirstColumn();
```

Renders the rows as a grid of cells to navigate with the keyboard, select as a range, copy as TSV and paste into the
editable columns, saved all or nothing through the signed `table.update-cells` route. `layoutToggle()` takes the
layouts to offer, `->spreadsheet()` makes it the default. A column of row numbers stays at the left edge, numbered
over the pages, and with a `rowLink()` each number opens its row like a row click in the list. See
[docs/spreadsheet-layout.md](docs/spreadsheet-layout.md).

### Empty State

```php
$table->emptyState(title: 'No rooms yet', description: 'Add the first room.', filteredTitle: 'No rooms match');
```

The component also takes an `emptyState` prop and an `#empty` slot. See [docs/empty-state.md](docs/empty-state.md).

### Persisting a Drag-and-Drop Order

```php
$table->reorderable('sort_order');                                   // signed package route
$table->reorderable('sort_order', url: route('rooms.reorder', $venue)); // your own route
```

See the reordering section of [docs/vue-component.md](docs/vue-component.md).

### Dragging Rows Out of the Table

```vue
<TableBuilder :table="table" draggable-rows/>
```

Rows and tiles become draggable onto a drop target of your own, such as a folder list, carrying the
dragged or selected row keys under `TABLE_BUILDER_ROWS_MIME`. Ignored while reorder handles show. See
the dragging rows section of [docs/vue-component.md](docs/vue-component.md).

### Multiple Select Filters

```php
$table->selectFilter('status', TicketStatus::options(), multiple: true);   // ?filter[status]=open,in_progress
$table->selectFilter('status', TicketStatus::options(), multiple: true, presets: [
    'Action needed' => [7, 5, 6],   // a segment in the toolbar that sets exactly these values
    'All open' => [1, 2, 3],
]);
```

### Pinned Filters

```php
$table->selectFilter('status', TicketStatus::options(), multiple: true, pinned: true);   // in the toolbar, not in the filter dropdown
```

### Toggle Filters

```php
$table->toggleFilter('scope', ['mine' => 'Mine', 'all' => 'Everyone'], $callback, defaultValue: 'mine');   // a segmented group at the start of the toolbar
```

### Date Filters

```php
$table->dateFilter('created_at');
$table->dateRangeFilter('period', column: 'starts_at');   // ?filter[period]=2026-10-01..2026-10-31
```

### Query Keys

```php
$table->filterQueryKey('f');   // ?f[status]=open instead of ?booking_filter[status]=open
$table->queryPrefix('');       // no prefix on sort, filter, page, perPage and columns
```

### Expected Data Structure

The TableBuilder component expects data in this format:

```typescript
{
  data: [
    { id: 1, name: 'John Doe', email: 'john@example.com' },
    { id: 2, name: 'Jane Smith', email: 'jane@example.com' },
  ],
  columns: [
    { key: 'id', label: 'ID', sortable: false },
    { key: 'name', label: 'Name', sortable: true, sorted: 'asc' },
    { key: 'email', label: 'Email', sortable: true },
  ],
  pagination: {
    current_page: 1,
    from: 1,
    to: 15,
    total: 50,
    per_page: 15,
    last_page: 4,
    links: [...],
    next_page_url: '/users?page=2',
    prev_page_url: null,
  }
}
```

## Sorting

Sorting is handled automatically when you mark columns as sortable. Click on column headers to toggle between:
- Ascending (↑)
- Descending (↓)
- No sort (default)

The component uses Inertia.js to make requests with `preserve-state` and `preserve-scroll` for a smooth user experience.
Every sort, filter, search or page change replaces the current history entry; pass `history="push"` to add one per change.

## Pagination

Pagination is automatically rendered when the data includes pagination information. The component will show:
- Current page and total pages
- Previous/Next navigation buttons
- Total results count

It also shows when all results fit on one page and `total` is known, unless `TableBuilder::hidePaginationWhenResourceContainsOnePage()` is set.

## Customization

### Styling

The table uses shadcn-vue components with Tailwind CSS. You can customize the theme by modifying the CSS variables in `resources/css/app.css`:

```css
:root {
  --background: 0 0% 100%;
  --foreground: 222.2 84% 4.9%;
  /* ... other variables */
}
```

### Dark Mode

Dark mode is supported out of the box. Add the `dark` class to your HTML element to enable it:

```html
<html class="dark">
```

## Troubleshooting

### TypeScript errors

Make sure your `tsconfig.json` includes the path alias:

```json
{
  "compilerOptions": {
    "paths": {
      "@/*": ["./resources/js/*"]
    }
  }
}
```

For the `@table-builder` alias, add its two `tsconfig.json` paths from the installation section of the README.

### Icons not showing

Ensure `@lucide/vue` is installed:

```bash
npm install @lucide/vue
```

### Styles not applying

1. Make sure Tailwind CSS is properly configured
2. Import the CSS file in your app entry point
3. Run `npm run dev` to compile assets
