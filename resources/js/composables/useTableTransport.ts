import {computed, ref, watch, type Ref} from 'vue'
import {router} from '@inertiajs/vue3'
import type {Column, Filter, PaginationData, RowAction, TableData, Totals} from '../types/table-builder'

export type TableTransport = 'inertia' | 'http'

export type TableHistory = 'replace' | 'push'

export interface TableQuery {
    sort: string | null
    filters: Record<string, string>
    search: string
    page: number
    perPage: number | null
}

export interface TableResponse {
    data: any[]
    pagination?: PaginationData | null
    rowActions?: RowAction[][]
    totals?: Totals | null
}

export type TableFetcher = (query: TableQuery, source: string) => Promise<unknown>

export type TableAdapter = (payload: any) => TableResponse

export interface TableTransportOptions {
    table: Ref<TableData>
    transport: Ref<TableTransport>
    source: Ref<string | undefined>
    name: Ref<string>
    only?: string[]
    fetcher?: TableFetcher
    adapter?: TableAdapter
    history?: TableHistory
}

function isDefaultToggleValue(filter: Filter): boolean {
    return Boolean(filter.toggle) && filter.defaultValue !== undefined && String(filter.value) === filter.defaultValue
}

function readInitialQuery(table: TableData): TableQuery {
    return {
        sort: table.defaultSort || null,
        filters: Object.fromEntries(
            (table.filters ?? [])
                .filter((filter) => filter.value && !isDefaultToggleValue(filter))
                .map((filter) => [filter.key, String(filter.value)])
        ),
        search: table.searchInputs?.global?.value ?? '',
        page: table.pagination?.current_page ?? 1,
        perPage: table.pagination?.per_page ?? null,
    }
}

function defaultAdapter(payload: any): TableResponse {
    if (Array.isArray(payload)) {
        return {data: payload, pagination: null}
    }

    return {
        data: payload?.data ?? [],
        pagination: payload?.pagination ?? payload?.meta ?? null,
        rowActions: Array.isArray(payload?.rowActions) ? payload.rowActions : undefined,
        totals: payload?.totals ?? null,
    }
}

let warnedAboutUnscopedRefresh = false

function warnAboutUnscopedRefresh(only?: string[]): void {
    if (only?.length || warnedAboutUnscopedRefresh || !import.meta.env.DEV) {
        return
    }

    warnedAboutUnscopedRefresh = true

    console.warn(
        '[table-builder] This table polls over the inertia transport without an `only` prop, so every tick reloads all page props. Pass `:only="[\'yourTableProp\']"` to reload only the table.',
    )
}

export function xsrfHeaders(): Record<string, string> {
    const token = document.cookie.match(/(?:^|;\s*)XSRF-TOKEN=([^;]*)/)

    return token ? {'X-XSRF-TOKEN': decodeURIComponent(token[1])} : {}
}

const defaultFetcher: TableFetcher = async (query, source) => {
    const url = new URL(source, window.location.origin)

    if (query.sort) {
        url.searchParams.set('sort', query.sort)
    }

    Object.entries(query.filters).forEach(([key, value]) => {
        if (value) {
            url.searchParams.set(`filter[${key}]`, value)
        }
    })

    if (query.search) {
        url.searchParams.set('filter[global]', query.search)
    }

    if (query.page > 1) {
        url.searchParams.set('page', String(query.page))
    }

    if (query.perPage) {
        url.searchParams.set('perPage', String(query.perPage))
    }

    const response = await fetch(url.toString(), {headers: {Accept: 'application/json'}})

    if (!response.ok) {
        throw new Error(`Request failed with status ${response.status}`)
    }

    return response.json()
}

export function useTableTransport(options: TableTransportOptions) {
    const {table: initial, transport, source, name} = options

    const query = ref<TableQuery>(readInitialQuery(initial.value))
    const fetched = ref<TableResponse | null>(null)
    const loading = ref(false)
    const error = ref<string | null>(null)

    const isHttp = computed(() => transport.value === 'http')
    const pending = computed(() => isHttp.value && (loading.value || (fetched.value === null && error.value === null)))

    const namespacedKey = (key: 'sort' | 'filter' | 'page' | 'perPage') =>
        initial.value.queryKeys?.[key] ?? (name.value !== 'default' ? `${name.value}_${key}` : key)
    const filterKey = (key: string) => `${namespacedKey('filter')}[${key}]`

    const table = computed<TableData>(() => {
        const base = initial.value

        if (!isHttp.value) {
            return base
        }

        return {
            ...base,
            data: fetched.value?.data ?? [],
            pagination: fetched.value?.pagination ?? undefined,
            rowActions: fetched.value?.rowActions ?? [],
            totals: fetched.value?.totals ?? null,
            filters: (base.filters ?? []).map((filter) => ({
                ...filter,
                value: query.value.filters[filter.key] ?? (filter.toggle ? filter.defaultValue ?? null : null),
            })),
            searchInputs: {
                ...base.searchInputs,
                ...(base.searchInputs?.global
                    ? {global: {...base.searchInputs.global, value: query.value.search}}
                    : {}),
            },
        }
    })

    let latestRequest = 0

    async function load(silent = false): Promise<void> {
        if (!source.value) {
            error.value = 'A source url is required when using the http transport.'

            return
        }

        const request = ++latestRequest

        if (!silent) {
            loading.value = true
            error.value = null
        }

        try {
            const adapter = options.adapter ?? defaultAdapter
            const fetcher = options.fetcher ?? defaultFetcher

            const payload = await fetcher(query.value, source.value)

            if (request !== latestRequest) {
                return
            }

            fetched.value = adapter(payload)
            error.value = null
        } catch (exception) {
            if (request !== latestRequest) {
                return
            }

            error.value = exception instanceof Error ? exception.message : String(exception)
        } finally {
            if (request === latestRequest) {
                loading.value = false
            }
        }
    }

    function visit(params: URLSearchParams, onFinish?: () => void): void {
        router.get(window.location.pathname + '?' + params.toString(), {}, {
            preserveState: true,
            preserveScroll: true,
            replace: options.history !== 'push',
            ...(options.only ? {only: options.only} : {}),
            ...(onFinish ? {onFinish} : {}),
        })
    }

    function currentParams(): URLSearchParams {
        if (typeof window === 'undefined') {
            return new URLSearchParams()
        }

        return new URLSearchParams(window.location.search)
    }

    const signedParameters = ['signature', 'expires', 'table', 'params']

    function stateParams(): URLSearchParams {
        if (!isHttp.value) {
            const params = currentParams()

            signedParameters.forEach((key) => params.delete(key))

            return params
        }

        const params = new URLSearchParams()

        if (query.value.sort) {
            params.set(namespacedKey('sort'), query.value.sort)
        }

        Object.entries(query.value.filters).forEach(([key, value]) => {
            if (value) {
                params.set(filterKey(key), value)
            }
        })

        if (query.value.search) {
            params.set(filterKey('global'), query.value.search)
        }

        return params
    }

    function defaultSortKey(): string | null {
        return initial.value.defaultSort ? String(initial.value.defaultSort).replace(/^-/, '') : null
    }

    function sortFor(column: Column): 'asc' | 'desc' | false {
        if (isHttp.value) {
            if (!query.value.sort) {
                return false
            }

            const descending = query.value.sort.startsWith('-')
            const key = query.value.sort.replace(/^-/, '')

            return key === column.key ? (descending ? 'desc' : 'asc') : false
        }

        if (column.sorted) {
            return column.sorted as 'asc' | 'desc'
        }

        if (currentParams().has(namespacedKey('sort'))) {
            return false
        }

        if (!initial.value.defaultSort) {
            return false
        }

        const defaultDirection = String(initial.value.defaultSort).startsWith('-') ? 'desc' : 'asc'

        return column.key === defaultSortKey() ? (defaultDirection as 'asc' | 'desc') : false
    }

    function nextSort(column: Column): 'asc' | 'desc' | false {
        const current = sortFor(column)

        if (current === 'asc') {
            return 'desc'
        }

        if (current !== 'desc') {
            return 'asc'
        }

        return column.key === defaultSortKey() ? 'asc' : false
    }

    function applySort(column: Column): void {
        if (!column.sortable) {
            return
        }

        const direction = nextSort(column)

        applySortValue(direction ? (direction === 'desc' ? `-${column.key}` : column.key) : null)
    }

    function currentSortValue(): string | null {
        const column = (table.value.columns ?? []).find((candidate) => candidate.sortable && sortFor(candidate))

        if (!column) {
            return null
        }

        return sortFor(column) === 'desc' ? `-${column.key}` : column.key
    }

    function applySortValue(sort: string | null): void {
        if (isHttp.value) {
            query.value.sort = sort || null
            query.value.page = 1

            return void load()
        }

        const params = currentParams()

        if (sort) {
            params.set(namespacedKey('sort'), sort)
        } else {
            params.delete(namespacedKey('sort'))
        }

        visit(params)
    }

    function applyFilter(key: string, value: string, onFinish?: () => void): void {
        if (isHttp.value) {
            if (value) {
                query.value.filters[key] = value
            } else {
                delete query.value.filters[key]
            }

            query.value.page = 1

            return void load().finally(() => onFinish?.())
        }

        const params = currentParams()

        if (value) {
            params.set(filterKey(key), value)
        } else {
            params.delete(filterKey(key))
        }

        params.delete(namespacedKey('page'))

        visit(params, onFinish)
    }

    function applySearch(value: string): void {
        if (isHttp.value) {
            query.value.search = value
            query.value.page = 1

            return void load()
        }

        const params = currentParams()

        if (value) {
            params.set(filterKey('global'), value)
        } else {
            params.delete(filterKey('global'))
        }

        params.delete(namespacedKey('page'))

        visit(params)
    }

    function applyPerPage(value: string): void {
        if (isHttp.value) {
            query.value.perPage = Number(value)
            query.value.page = 1

            return void load()
        }

        const params = currentParams()
        params.set(namespacedKey('perPage'), value)
        params.delete(namespacedKey('page'))

        visit(params)
    }

    function applyPage(direction: -1 | 1): void {
        const current = table.value.pagination?.current_page ?? 1
        const target = current + direction

        if (isHttp.value) {
            query.value.page = Math.max(target, 1)

            return void load()
        }

        const params = currentParams()

        if (target <= 1) {
            params.delete(namespacedKey('page'))
        } else {
            params.set(namespacedKey('page'), String(target))
        }

        visit(params)
    }

    function resetFilters(): void {
        if (isHttp.value) {
            query.value.filters = {}
            query.value.search = ''
            query.value.page = 1

            return void load()
        }

        const params = currentParams()
        const prefix = `${namespacedKey('filter')}[`

        Array.from(params.keys())
            .filter((key) => key.startsWith(prefix))
            .forEach((key) => params.delete(key))

        params.delete(namespacedKey('page'))

        visit(params)
    }

    function reload(): void {
        if (isHttp.value) {
            return void load()
        }

        router.reload({preserveScroll: true, ...(options.only ? {only: options.only} : {})} as Parameters<typeof router.reload>[0])
    }

    function refresh(): void {
        if (isHttp.value) {
            return void load(true)
        }

        warnAboutUnscopedRefresh(options.only)

        router.reload({...(options.only ? {only: options.only} : {})})
    }

    if (isHttp.value) {
        void load()
    }

    watch([source, transport], () => {
        if (isHttp.value) {
            void load()
        }
    })

    return {
        table,
        query,
        loading,
        pending,
        error,
        isHttp,
        sortFor,
        applySort,
        applySortValue,
        currentSortValue,
        applyFilter,
        applySearch,
        applyPerPage,
        applyPage,
        resetFilters,
        reload,
        refresh,
        stateParams,
    }
}
