# A VueJS/Inertia TableBuilder package for Laravel

[![Latest Version on Packagist](https://img.shields.io/packagist/v/comfycoders/laravel-vue-table-builder.svg?style=flat-square)](https://packagist.org/packages/comfycoders/laravel-vue-table-builder)
[![GitHub Tests Action Status](https://img.shields.io/github/actions/workflow/status/comfycoders/laravel-vue-table-builder/run-tests.yml?branch=main&label=tests&style=flat-square)](https://github.com/comfycoders/laravel-vue-table-builder/actions?query=workflow%3Arun-tests+branch%3Amain)
[![GitHub Code Style Action Status](https://img.shields.io/github/actions/workflow/status/comfycoders/laravel-vue-table-builder/fix-php-code-style-issues.yml?branch=main&label=code%20style&style=flat-square)](https://github.com/comfycoders/laravel-vue-table-builder/actions?query=workflow%3A"Fix+PHP+code+style+issues"+branch%3Amain)
[![Total Downloads](https://img.shields.io/packagist/dt/comfycoders/laravel-vue-table-builder.svg?style=flat-square)](https://packagist.org/packages/comfycoders/laravel-vue-table-builder)

A powerful and flexible table builder package for Laravel with Vue 3, Inertia.js, and shadcn-vue components.

## CrudBuilder

Want a complete CRUD solution? Our **[CrudBuilder](https://docs.comfycoders.nl/laravel-vue-crud-builder)** builds on top
of this TableBuilder **and** the FormBuilder to give you full create, read, update, and delete flows without repetitive
boilerplate.

- **Docs:** [docs.comfycoders.nl/laravel-vue-crud-builder](https://docs.comfycoders.nl/laravel-vue-crud-builder)
- **GitHub:** [github.com/ComfyCodersBV/laravel-vue-crud-builder](https://github.com/ComfyCodersBV/laravel-vue-crud-builder)

Installing the CrudBuilder pulls in this package automatically as a Composer dependency.

## Installation

You can install the package via composer:

```bash
composer require tranquil-tools/laravel-vue-table-builder
```

Install the required npm packages:

```bash
npm install reka-ui @lucide/vue
```

Alter your `vite.config.ts` to add an `@table-builder` alias:

```ts
import {defineConfig} from 'vite';
import path from 'path';

export default defineConfig({
    plugins: [
        // ...
    ],
    resolve: {
        alias: {

            // Add this:

            '@table-builder': path.resolve(__dirname, 'vendor/tranquil-tools/laravel-vue-table-builder/resources/js'),
        },
    },
});
```

With TypeScript, map the same alias in `tsconfig.json`, so `vue-tsc` also resolves `@table-builder` and imports such
as `@table-builder/lib/row-drag` from your own code and from packages built on this one:

```json
{
    "compilerOptions": {
        "paths": {
            "@table-builder": [
                "./vendor/tranquil-tools/laravel-vue-table-builder/resources/js/index.ts"
            ],
            "@table-builder/*": [
                "./vendor/tranquil-tools/laravel-vue-table-builder/resources/js/*"
            ]
        }
    }
}
```

You can publish the config file with:

```bash
php artisan vendor:publish --tag="table-builder-config"
```

The config ships with [tranquil-tools/laravel-table-builder](https://gitlab.comfycoders.nl/tranquil-tools/laravel-table-builder/-/blob/main/config/table-builder.php). An application that published `config/vue-table-builder.php` before 1.9 keeps working; rename the file when convenient.

## Usage

### Backend (Laravel)

Create a table class:

```php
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
            ->defaultSort('name')
            ->withGlobalSearch(columns: ['name', 'email'])
            ->column('id', 'ID')
            ->column('name', 'Name', sortable: true)
            ->column('email', 'Email', sortable: true)
            ->column('created_at', 'Created', sortable: true)
            ->paginate(25);
    }
}
```

In your controller:

```php
use Inertia\Inertia;

public function index()
{
    return Inertia::render('Users/Index', [
        'table' => \App\Tables\UsersTable::build(),
    ]);
}
```

### Frontend (Vue)

Import the TableBuilder component:

```vue

<script setup lang="ts">
    import {TableBuilder} from '@/components'
    import type {TableData} from '@/types/table-builder'

    defineProps<{
        table: TableData
    }>()
</script>

<template>
    <div>
        <h1>Users</h1>
        <TableBuilder :table="table"/>
    </div>
</template>
```

### Features

- 🎨 Beautiful UI with shadcn-vue table components
- 🔍 Sortable columns with visual indicators
- 📄 Pagination with Inertia.js optimization
- 🎯 Nested relationship support (e.g., `user.company.name`)
- 🚀 Built with TypeScript for type safety
- ⚡ Optimized navigation with preserve-state and preserve-scroll, replacing the history entry so Back leaves the page instead of stepping through every search or page
- 🔌 Optional HTTP transport to drive a table from an API instead of the Inertia page
- 🧩 Scoped slots for cells, row actions and extra toolbar controls
- 🔗 Row links that work with the mouse anywhere on the row and with Tab and Enter through a hidden link in the first cell, also with a `post`, `put`, `patch` or `delete` method
- 🔗 Cell links: a column `url` turns a cell into a link of its own, for example a count that opens a filtered overview
- ↕️ Drag-reorderable rows, per-row classes, a `row-click` event and a `row-after` slot for nested rows
- 📂 Rows and tiles you can drag out of the table with `draggableRows`, carrying the dragged or selected row keys to a drop target of your own, such as a folder list
- 🔘 Row actions defined in the Table class, hidden or disabled per row, with a confirm question (through your own dialog with `registerConfirmHandler()`) and an icon per row or as icon-only buttons, file downloads, links that open in a new tab with `newTab: true` and Inertia visit options such as `replace` and `preserveScroll`; double clicks are guarded with a busy state
- 🧱 A grid layout that renders the rows as responsive tiles, with a list/grid switch kept in the url, or tiles on phones and rows from a breakpoint with `gridBelow()`
- 📐 `hideBelow` hides a less important column, header included, below a breakpoint
- 👆 Touch-sized buttons, menu items and checkbox hit areas on coarse pointers, compact with a mouse
- ☑️ Bulk selection with Shift-click to select a range of rows, a bulk actions bar that can stay visible without a selection, actions shown as buttons on that bar and selection presets such as "Select all unread"
- 💾 Server-side reorder persistence on an order column
- ✏️ Inline cell editing with text, select, number (with decimals), checkbox and toggle editors, validated and stored by a signed route, gated per column and per row, with an optimistic update that rolls back on a refusal
- 📊 A spreadsheet layout with a cell cursor, keyboard navigation, range selection, copy as TSV and paste into the editable cells, saved all or nothing through one signed request, and sticky row numbers that open the row link
- ✅ Select filters with several values as checkboxes, sent as one comma separated value, with "only" and "clear all" actions and presets as a segmented group in the toolbar that name the options they select and switch off with a second click
- 🔀 Toggle filters as a segmented group at the start of the toolbar, with exactly one option always active (the default option stays out of the url)
- 📌 Pinned filters in the toolbar next to the search, with the same control as in the filter dropdown
- 📅 Date, date range and number filters, configurable query keys and empty states
- 🔎 A global search inline next to the filters, or on its own row above them with `searchPlacement('above')` per table or app-wide
- 🧹 A search term normalizer per search input or column, so `06 1234 5678` finds `0612345678`
- 🧠 Power search: `key:value` tokens such as `status:blocked logins:>2000 -admin:yes` in the global search, with a syntax popover, suggestions while typing and a notice with a suggestion for a typo
- 📏 A compact density with smaller cells, headers and row action buttons, per table or app-wide with `TableBuilder::defaultDensity('compact')`
- 📱 Fully responsive design

## Changelog

Please see [CHANGELOG](CHANGELOG.md) for more information on what has changed recently.

## Credits

- [ComfyCoders B.V.](https://comfycoders.nl)

## License

The MIT License (MIT). Please see [License File](LICENSE.md) for more information.
