import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import {router} from '@inertiajs/vue3'
import {flushPromises, mount, type VueWrapper} from '@vue/test-utils'
import TableBuilder from '../../resources/js/components/TableBuilder.vue'
import type {SearchSyntax, TableData} from '../../resources/js/types/table-builder'

vi.mock('@inertiajs/vue3', () => ({
    router: {get: vi.fn(), reload: vi.fn(), post: vi.fn(), visit: vi.fn()},
    usePage: () => ({
        props: {
            vue_table_builder_table_translations: {
                search_syntax: {
                    help: 'Search syntax',
                    open_help: 'Show the search syntax',
                    exclude: 'Exclude with a minus',
                    quote: 'Quote values with spaces',
                    suggestions: 'Suggestions',
                    value: 'value',
                },
            },
        },
    }),
}))

function syntax(notices: SearchSyntax['notices'] = []): SearchSyntax {
    return {
        keys: [
            {key: 'status', label: 'Status', type: 'select', options: [{value: 'active', label: 'Active'}, {value: 'blocked', label: 'Blocked'}]},
            {key: 'logins', label: 'Logins', type: 'number', options: []},
            {key: 'joined', label: 'Joined', type: 'date', options: []},
        ],
        notices,
    }
}

function searchTable(searchSyntax: SearchSyntax | null = syntax(), value = ''): TableData {
    return {
        name: 'lines',
        data: [],
        columns: [],
        filters: [],
        searchInputs: {global: {key: 'global', label: 'Search...', value}},
        searchSyntax,
        perPageOptions: [],
        defaultSort: '',
        bulkActions: [],
        rowLinks: [],
        rowLinkType: '',
        rowLinkTarget: '_self',
    } as unknown as TableData
}

let wrapper: VueWrapper | null = null

function mountTable(table: TableData): VueWrapper {
    wrapper = mount(TableBuilder, {props: {table}, attachTo: document.body})

    return wrapper
}

async function type(input: ReturnType<VueWrapper['find']>, value: string): Promise<void> {
    await input.setValue(value)
    await flushPromises()
}

function optionTexts(): string[] {
    return Array.from(document.querySelectorAll('[data-search-suggestions] [role="option"]')).map((option) => option.getAttribute('data-suggestion') ?? '')
}

describe('TableBuilder power search', () => {
    beforeEach(() => {
        vi.mocked(router.get).mockClear()
        window.history.replaceState({}, '', '/lines')
    })

    afterEach(() => {
        wrapper?.unmount()
        wrapper = null
        vi.useRealTimers()
    })

    it('keeps the plain search without the syntax', () => {
        const table = mountTable(searchTable(null))

        expect(table.find('[data-search-syntax-help]').exists()).toBe(false)
        expect(table.find('[data-testid="table-search"]').attributes('role')).toBeUndefined()
    })

    it('opens a help popover with example tokens per searchable filter', async () => {
        const table = mountTable(searchTable())
        const trigger = table.find('[data-search-syntax-help]')

        expect(trigger.attributes('aria-label')).toBe('Show the search syntax')

        await trigger.trigger('click')
        await flushPromises()

        const popover = document.querySelector('[data-search-syntax]')!
        const examples = (key: string) => Array.from(popover.querySelectorAll(`[data-search-syntax-key="${key}"] code`)).map((code) => code.textContent)

        expect(popover.querySelector('h2')?.textContent).toBe('Search syntax')
        expect(examples('status')).toEqual(['status:active', 'status:active,blocked'])
        expect(examples('logins')).toEqual(['logins:>10', 'logins:10..50'])
        expect(examples('joined')[0]).toBe('joined:today')
        expect(popover.querySelector('[data-search-syntax-tips]')?.textContent).toContain('Exclude with a minus')
        expect(popover.querySelector('[data-search-syntax-tips]')?.textContent).toContain('-status:active')
        expect(trigger.attributes('aria-expanded')).toBe('true')
    })

    it('suggests keys and then values and picks them with the keyboard', async () => {
        const table = mountTable(searchTable())
        const input = table.find('[data-testid="table-search"]')

        expect(input.attributes('role')).toBe('combobox')

        await type(input, 'sta')

        expect(input.attributes('aria-expanded')).toBe('true')
        expect(optionTexts()).toEqual(['status:'])

        await input.trigger('keydown', {key: 'ArrowDown'})

        const active = document.querySelector('[role="option"][aria-selected="true"]')!

        expect(input.attributes('aria-activedescendant')).toBe(active.id)

        await input.trigger('keydown', {key: 'Enter'})
        await flushPromises()

        expect((input.element as HTMLInputElement).value).toBe('status:')
        expect(optionTexts()).toEqual(['status:active', 'status:blocked'])

        await input.trigger('keydown', {key: 'Tab'})
        await flushPromises()

        expect((input.element as HTMLInputElement).value).toBe('status:active ')
        expect(input.attributes('aria-expanded')).toBe('false')
    })

    it('closes the suggestions on escape and picks one with the mouse', async () => {
        const table = mountTable(searchTable())
        const input = table.find('[data-testid="table-search"]')

        await type(input, 'status:b')
        await input.trigger('keydown', {key: 'Escape'})

        expect(input.attributes('aria-expanded')).toBe('false')

        await type(input, 'john -status:')

        document.querySelector<HTMLElement>('[data-suggestion="-status:blocked"]')!.click()
        await flushPromises()

        expect((input.element as HTMLInputElement).value).toBe('john -status:blocked ')
    })

    it('shows the notices of the payload under the search', () => {
        const table = mountTable(searchTable(syntax([{token: 'status:blokced', message: 'Unknown value "blokced" for Status. Did you mean "blocked"?'}]), 'status:blokced'))

        const notices = table.find('[data-search-notices]')

        expect(notices.attributes('aria-live')).toBe('polite')
        expect(notices.text()).toBe('Unknown value "blokced" for Status. Did you mean "blocked"?')
        expect(table.find('[data-testid="table-search"]').attributes('aria-describedby')).toBe(notices.attributes('id'))
    })

    it('sets the search from a template ref with the debounce of typing', async () => {
        vi.useFakeTimers()

        const table = mountTable(searchTable())

        ;(table.vm as unknown as {setSearch: (term: string) => void}).setSearch('status:blocked logins:>2000')
        await flushPromises()

        expect((table.find('[data-testid="table-search"]').element as HTMLInputElement).value).toBe('status:blocked logins:>2000')
        expect(router.get).not.toHaveBeenCalled()

        vi.advanceTimersByTime(400)

        const url = vi.mocked(router.get).mock.calls.at(-1)![0] as string

        expect(new URLSearchParams(url.split('?')[1]).get('lines_filter[global]')).toBe('status:blocked logins:>2000')
    })
})
