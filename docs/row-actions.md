# Row Actions

Define the buttons of every row in the Table class. The component renders them in a trailing
column, so a page needs no `#actions` slot.

```php
$table
    ->rowAction('Edit', url: fn (Room $room) => route('rooms.edit', $room))
    ->rowAction(
        'Delete',
        url: fn (Room $room) => route('rooms.destroy', $room),
        method: 'delete',
        confirm: 'Delete this room?',
        variant: 'destructive',
        visible: fn (Room $room) => $viewer->can('delete', $room),
        disabled: fn (Room $room) => $room->units_count > 0 ? 'The room still has units' : false,
    );
```

## Signature

```php
rowAction(
    string $label,
    string|Closure|null $url = null,
    ?string $route = null,
    string $method = 'get',
    string|Closure|null $confirm = null,
    string $variant = 'outline',
    bool|Closure $visible = true,
    bool|string|Closure $disabled = false,
    ?string $key = null,
    bool|string $download = false,
    string|Closure|null $icon = null,
    ?bool $iconOnly = null,
    bool $newTab = false,
    ?bool $replace = null,
    ?bool $preserveState = null,
    ?bool $preserveScroll = null,
    ?array $only = null,
): self
```

| Parameter  | Description                                                                                                  |
|------------|--------------------------------------------------------------------------------------------------------------|
| `label`    | Button text                                                                                                  |
| `url`      | A fixed url, or a callback receiving the row item. Returning `null` hides the action for that row            |
| `route`    | A route name resolved as `route($route, $item)`; use `url` when the route needs more parameters              |
| `method`   | `get`, `post`, `put`, `patch` or `delete`                                                                     |
| `confirm`  | Question asked before the action runs, or a callback receiving the row item. `null` or `''` asks nothing     |
| `variant`  | Button variant: `default`, `success`, `destructive`, `outline`, `secondary`, `ghost` or `link`               |
| `visible`  | `false` or a callback returning `false` leaves the action out of the payload for that row                    |
| `disabled` | `true`, or a callback returning `true` or a reason string. The reason is shown as the button's tooltip      |
| `key`      | Identifier of the action, defaults to the slug of the label. Registering a key again replaces the action     |
| `download` | `true` or a file name: the action downloads a file instead of visiting a page. Only with the `get` method    |
| `icon`     | Name of an icon shown before the label, or a callback receiving the row item. `null` or `''` shows none       |
| `iconOnly` | `true` shows only the icon, `false` keeps the label; `null` follows the table and global default             |
| `newTab`   | `true` opens the url in a new tab as a plain link instead of an Inertia visit. Only with `get`, not with `download` |
| `replace`, `preserveState`, `preserveScroll`, `only` | Options of the Inertia visit the action makes; `null` leaves the default. Not with `download` or `newTab`. See [Visit Options](#visit-options) |

`url` or `route` is required.

## Confirmation Per Row

A callback for `confirm` gets the row item, like `url`, `visible` and `disabled`, so the question can
name the row. It is resolved on the server, the payload carries the resulting string:

```php
$table->rowAction(
    'Disconnect',
    url: fn (App $app) => route('apps.disconnect', $app),
    method: 'delete',
    confirm: fn (App $app) => "Disconnect {$app->name}?",
);
```

Return `null` or an empty string to run the action on that row without asking. Requires
`tranquil-tools/laravel-table-builder` 1.1.

## Icons

An action can show an icon before its label. PHP sends only a name; the page decides which component it stands for,
so the bundle only holds the icons you use. Register them once, for example with the Lucide names, before the app
mounts:

```php
$table
    ->rowAction('Enable', url: fn (Tool $tool) => route('tools.enable', $tool), method: 'put', icon: 'power')
    ->rowAction('Edit', url: fn (Tool $tool) => route('tools.edit', $tool), icon: fn (Tool $tool) => $tool->locked ? 'lock' : 'pencil');
```

```ts
import {Lock, Pencil, Power} from '@lucide/vue'
import {registerRowActionIcons} from '@table-builder'

registerRowActionIcons({power: Power, lock: Lock, pencil: Pencil})
```

A single table can pass or override icons with the `rowActionIcons` prop:
`<TableBuilder :table="table" :row-action-icons="{power: Power}"/>`. The icon is `aria-hidden` and the label stays,
so screen readers read the same button as before. An unknown name renders the label only. A custom `#actions` slot
can look an icon up with `resolveRowActionIcon(action.icon)`.

The resolved action carries `icon` only when it has one. Requires `tranquil-tools/laravel-table-builder` 1.2.

## Icon-Only Buttons

Generic actions such as edit and delete read better as a compact icon button. `iconOnly: true` renders only the icon.
On a table with [compact density](vue-component.md#density) the row action buttons render smaller (`size-7` / `h-7`):

```php
$table
    ->rowAction('Edit', url: fn (Room $room) => route('rooms.edit', $room), icon: 'pencil', iconOnly: true)
    ->rowAction('Delete', url: fn (Room $room) => route('rooms.destroy', $room), method: 'delete', icon: 'trash-2', iconOnly: true);
```

`rowActionsIconOnly()` does this for every action of the table that has an icon; an action opts out with
`iconOnly: false`.

- The button is square (`size="icon-sm"`) and the label becomes its `aria-label` and `title` tooltip, so screen
  readers and hover still name it.
- A disabled action shows `Label: reason` as its tooltip and accessible name.
- While a non-`get` action runs, the spinner takes the place of the icon.
- The option needs an icon: the payload carries `iconOnly: true` only when the action has an icon name for that row,
  and the page shows the label anyway when that name is not registered.

### One Switch for the Whole App

Turn icon-only buttons on for every table in a service provider, and give the common actions a default icon so the
table classes need no `icon:`:

```php
use TranquilTools\TableBuilder\TableBuilder;

public function boot(): void
{
    TableBuilder::defaultRowActionsIconOnly();
    TableBuilder::defaultRowActionIcons();
}
```

```ts
import {registerDefaultRowActionIcons} from '@table-builder'

registerDefaultRowActionIcons()
```

`defaultRowActionIcons()` maps an action key to an icon name, used when the action has no icon of its own. Without
arguments it is `['edit' => 'pencil', 'delete' => 'trash-2']`. An action with the `delete` method gets the `delete`
icon whatever its key. The key is the slug of the label, so Dutch labels need their own entries:

```php
TableBuilder::defaultRowActionIcons([
    'bewerken' => 'pencil',
    'verwijderen' => 'trash-2',
]);
```

`registerDefaultRowActionIcons()` registers the Lucide `Pencil` and `Trash2` components as `pencil` and `trash-2`, and
`archive`, `trash`, `mail`, `mail-open`, `folder-input`, `shield-alert`, `shield-check` and `list-checks` for a message
list. Register any other name with `registerRowActionIcons()`. Both PHP defaults are off by default. A table overrides
the global icon-only default with `rowActionsIconOnly(false)`. Requires `tranquil-tools/laravel-table-builder` 1.3.

## Authorization

Hidden actions are never sent to the browser, so `visible` is the place for policy checks. Keep the
same check on the route the action points to: hiding a button does not protect the endpoint.

Use `disabled` with a reason when the user should see that the action exists but cannot use it now.

## How They Run

- `get` actions render as a link. A click visits the url through Inertia; ctrl, cmd and middle
  clicks open a new tab as usual. A `newTab` action renders with `target="_blank"` and never makes an Inertia visit;
  see [Opening in a New Tab](#opening-in-a-new-tab).
- Other methods are sent as an Inertia visit with that method and `preserveScroll`. With the `http`
  transport they are sent with `fetch()` and the table reloads afterwards.
- [Visit options](#visit-options) of the action are passed to its Inertia visit, for `get` and other methods.
- `confirm` asks through the component's `confirm` prop, else through the handler registered with
  `registerConfirmHandler()`, and only falls back to the component's own dialog when neither is set. The browser's
  `window.confirm()` is never used:

```vue
<TableBuilder :table="table" :confirm="(message) => dialog.ask(message)"/>
```

Register the app's own dialog once, in the entry file, so every table uses it without a prop:

```ts
import {registerConfirmHandler} from '@table-builder'

registerConfirmHandler((message, details) => dialog.ask(message, details?.text))
```

The prop and the handler may return a boolean or a promise of one. Bulk actions use the same prop and pass a second `details` argument; see
[Bulk Actions](bulk-actions.md#confirmation-dialog).

## While an Action Runs

A table runs one row action at a time, so a double click sends one request:

- From the click until the request is done, every row action of the table is disabled: the buttons get `disabled`,
  the `get` and download links get `aria-disabled="true"` and ignore clicks. That includes the time the confirm
  question is open, so a second click does not ask twice.
- While the request of a non-`get` action runs, the clicked button gets `aria-busy="true"` and a spinning icon
  (`data-row-action-spinner`) in place of its own icon.
- The actions are enabled again when the Inertia visit finishes, fails or is cancelled, or when the `fetch()` of the
  `http` transport settles. A cancelled or failed confirm question enables them right away.
- A `get` action, a download and a new tab action hold the guard only while their confirm question is open: the visit
  leaves the page, a second Inertia visit replaces the first, and a download or a new tab leaves the page as it is.

## Downloads

A file download, such as an invoice PDF, must not go through an Inertia visit: Inertia expects a page
back and shows the file as an error. Mark the action with `download`:

```php
$table->rowAction(
    'PDF',
    url: fn (Invoice $invoice) => route('invoices.pdf', $invoice),
    download: true,
);

$table->rowAction('CSV', url: fn (Report $report) => route('reports.csv', $report), download: 'report.csv');
```

The component renders a plain link with a `download` attribute, so the browser fetches the file
itself and the page stays where it is. A string sets the suggested file name; with `true` the
`Content-Disposition` header of the response decides, which is what `response()->download()` and
`Storage::download()` send. A download with a `confirm` question asks first and then starts the
download. The `run` function of the `#actions` slot downloads too.

The resolved action carries `download: true` or the file name; other actions have no `download` key.

## Opening in a New Tab

A preview, a public page or a page outside the Inertia app, such as a Blade page or a PDF the browser shows inline,
opens in a new tab with `newTab`:

```php
$table->rowAction(
    'Preview',
    url: fn (Page $page) => route('pages.preview', $page),
    newTab: true,
);
```

The component renders a plain link with `target="_blank"` and `rel="noopener"`, so the browser opens the url itself
and the target page does not need to be an Inertia page. A new tab action with a `confirm` question asks first and
then opens the tab with `window.open()`. The `run` function of the `#actions` slot opens a new tab too. A browser
may block that `window.open()` when an async confirm dialog takes the click's user activation away; without a
`confirm` question the browser follows the link itself and nothing is blocked.

Only a `get` action without `download` can open in a new tab; any other combination throws an
`InvalidArgumentException` when the table is built. The resolved action carries `newTab: true`; other actions have no
`newTab` key. Requires `tranquil-tools/laravel-table-builder` 1.13.

## Visit Options

A `get` action makes a plain Inertia visit: it adds a history entry, scrolls to the top and resets the page state. An
action that stays on the same page, such as one that opens a dialog through a query parameter, sets the options of
that visit:

```php
$table->rowAction(
    'Call',
    url: fn (Contact $contact) => route('contacts.index', ['call' => $contact->id]),
    replace: true,
    preserveState: true,
    preserveScroll: true,
);
```

| Option           | Effect on the Inertia visit                                                       |
|------------------|-----------------------------------------------------------------------------------|
| `replace`        | Replaces the current history entry instead of adding one                          |
| `preserveState`  | Keeps the local state of the page components instead of resetting it              |
| `preserveScroll` | Keeps the scroll position                                                         |
| `only`           | Reloads only these props, such as `['contacts']`                                  |

Leave an option `null` to keep the Inertia default. A non-`get` action already preserves the scroll; set
`preserveScroll: false` to scroll to the top after it. An empty `only` list counts as not set. The options do not
apply to the `http` transport, which sends a non-`get` action with `fetch()`.

The resolved action carries the options that are set under `visit`, such as
`visit: {replace: true, preserveScroll: true}`; other actions have no `visit` key. A `download` or `newTab` action
makes no Inertia visit, so visit options on it throw an `InvalidArgumentException` when the table is built. Requires
`tranquil-tools/laravel-table-builder` 1.14.

## Custom Rendering

An `#actions` slot still wins over the built-in buttons. It receives the resolved actions of the
row and a `run` function, so you can restyle them and keep the behaviour:

```vue
<TableBuilder :table="table">
    <template #actions="{actions, run}">
        <DropdownMenu>
            <DropdownMenuItem
                v-for="action in actions"
                :key="action.key"
                :disabled="action.disabled"
                @click="run(action)"
            >
                {{ action.label }}
            </DropdownMenuItem>
        </DropdownMenu>
    </template>
</TableBuilder>
```

`run` keeps the guard of [While an Action Runs](#while-an-action-runs): it does nothing while another row action of
the table runs. The slot gets no busy state, so a custom rendering shows none.

The resolved actions are also in `table.rowActions`, an array with one list of actions per row.

## Matching an Action to Its Row

Every resolved action carries `rowKey`: the row key of its row, the same value as the row's `__key` (the model key,
or the column set with `rowKey()`). A dialog that opens from an action finds its row by that key, without parsing the
url:

```ts
const editing = ref<RowAction | null>(null)

const editedRow = computed(() =>
    table.data.find((row) => row.__key === editing.value?.rowKey) ?? null,
)
```

A row without a key sends its actions without `rowKey`.
