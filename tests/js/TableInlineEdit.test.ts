import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import {router} from '@inertiajs/vue3'
import {flushPromises, mount} from '@vue/test-utils'
import TableBuilder from '../../resources/js/components/TableBuilder.vue'
import type {CellEditor, Column, TableData} from '../../resources/js/types/table-builder'

const page = vi.hoisted(() => ({props: {} as Record<string, unknown>}))

vi.mock('@inertiajs/vue3', () => ({
    router: {get: vi.fn(), reload: vi.fn(), post: vi.fn(), visit: vi.fn()},
    usePage: () => page,
}))

function editor(type: CellEditor['type'], overrides: Partial<CellEditor> = {}): CellEditor {
    return {type, options: [], decimals: 0, min: null, max: null, step: null, placeholder: null, ...overrides}
}

function column(key: string, editable: CellEditor | null = null): Column {
    return {
        key,
        label: key,
        can_be_hidden: false,
        hidden: false,
        sortable: false,
        sorted: false,
        highlight: false,
        class: '',
        alignment: '',
        clickable: true,
        boolean: false,
        editable,
    }
}

function tableData(overrides: Partial<TableData> = {}): TableData {
    return {
        name: 'tasks',
        data: [
            {id: 1, title: 'Write &amp; test', hours: '1.50', done: true, __editable: {title: 'Write & test', hours: '1.50', done: true}},
            {id: 2, title: 'Locked', hours: '2.00', done: false},
        ],
        columns: [
            column('title', editor('text')),
            column('hours', editor('number', {decimals: 2, min: 0})),
            column('done', editor('toggle')),
        ],
        filters: [],
        searchInputs: {},
        perPageOptions: [],
        defaultSort: '',
        bulkActions: [],
        rowLinks: [],
        rowLinkType: '',
        rowLinkTarget: '_self',
        inlineEdit: {url: '/table/update-cell?signature=abc'},
        ...overrides,
    } as unknown as TableData
}

function jsonResponse(status: number, body: unknown): Response {
    return new Response(JSON.stringify(body), {status, headers: {'Content-Type': 'application/json'}})
}

const fetchMock = vi.fn()

beforeEach(() => {
    page.props = {
        vue_table_builder_table_translations: {
            inline_edit: {
                edit: 'Edit :column',
                error: 'Saving failed.',
                forbidden: 'Not allowed.',
                not_found: 'Gone.',
            },
        },
    }

    fetchMock.mockReset()
    vi.stubGlobal('fetch', fetchMock)
    vi.mocked(router.reload).mockClear()
})

afterEach(() => {
    vi.unstubAllGlobals()
})

function cell(wrapper: ReturnType<typeof mount>, row: number, key: string) {
    return wrapper.findAll('tbody tr')[row].find(`[data-column-key="${key}"]`)
}

function sentBody(): Record<string, unknown> {
    return JSON.parse(fetchMock.mock.calls[0][1].body)
}

describe('inline cell editing', () => {
    it('only offers an editor on the cells the row may edit', () => {
        const wrapper = mount(TableBuilder, {props: {table: tableData()}})

        expect(cell(wrapper, 0, 'title').find('[data-cell-trigger]').exists()).toBe(true)
        expect(cell(wrapper, 1, 'title').find('[data-editable-cell]').exists()).toBe(false)
        expect(cell(wrapper, 1, 'title').text()).toBe('Locked')
    })

    it('offers no editor without an update url', () => {
        const wrapper = mount(TableBuilder, {props: {table: tableData({inlineEdit: null})}})

        expect(wrapper.find('[data-editable-cell]').exists()).toBe(false)
    })

    it('keeps the cell content in place while the editor floats over it', async () => {
        const wrapper = mount(TableBuilder, {props: {table: tableData()}, attachTo: document.body})

        await cell(wrapper, 0, 'title').find('[data-cell-trigger]').trigger('click')

        const trigger = cell(wrapper, 0, 'title').find('[data-cell-trigger]')

        expect(trigger.exists()).toBe(true)
        expect(trigger.classes()).toContain('invisible')
        expect(cell(wrapper, 0, 'title').find('[data-cell-editor]').classes()).toContain('absolute')

        await cell(wrapper, 0, 'title').find('input').trigger('keydown', {key: 'Escape'})
        await flushPromises()

        expect(document.activeElement).toBe(cell(wrapper, 0, 'title').find('[data-cell-trigger]').element)
        expect(cell(wrapper, 0, 'title').find('[data-cell-trigger]').classes()).not.toContain('invisible')

        wrapper.unmount()
    })

    it('edits the raw value and saves it on enter', async () => {
        fetchMock.mockResolvedValue(jsonResponse(200, {updated: true, value: 'Ship it', display: 'SHIP IT', editable: true}))

        const wrapper = mount(TableBuilder, {props: {table: tableData()}, attachTo: document.body})

        await cell(wrapper, 0, 'title').find('[data-cell-trigger]').trigger('click')

        const input = cell(wrapper, 0, 'title').find('input')

        expect((input.element as HTMLInputElement).value).toBe('Write & test')

        await input.setValue('Ship it')
        await input.trigger('keydown', {key: 'Enter'})

        expect(cell(wrapper, 0, 'title').text()).toContain('Ship it')

        await flushPromises()

        expect(fetchMock).toHaveBeenCalledTimes(1)
        expect(fetchMock.mock.calls[0][0]).toBe('/table/update-cell?signature=abc')
        expect(sentBody()).toEqual({id: 1, column: 'title', value: 'Ship it'})
        expect(cell(wrapper, 0, 'title').text()).toContain('SHIP IT')
        expect(wrapper.emitted('cell-updated')?.[0]?.[0]).toMatchObject({key: 1, column: 'title', value: 'Ship it'})
        expect(router.reload).toHaveBeenCalled()

        wrapper.unmount()
    })

    it('cancels on escape without saving', async () => {
        const wrapper = mount(TableBuilder, {props: {table: tableData()}, attachTo: document.body})

        await cell(wrapper, 0, 'title').find('[data-cell-trigger]').trigger('click')

        const input = cell(wrapper, 0, 'title').find('input')

        await input.setValue('Something else')
        await input.trigger('keydown', {key: 'Escape'})
        await flushPromises()

        expect(fetchMock).not.toHaveBeenCalled()
        expect(cell(wrapper, 0, 'title').text()).toContain('Write & test')

        wrapper.unmount()
    })

    it('sends a number and keeps a value that did not change', async () => {
        fetchMock.mockResolvedValue(jsonResponse(200, {updated: true, value: '2.25', display: '2.25', editable: true}))

        const wrapper = mount(TableBuilder, {props: {table: tableData()}, attachTo: document.body})

        await cell(wrapper, 0, 'hours').find('[data-cell-trigger]').trigger('click')

        let input = cell(wrapper, 0, 'hours').find('input')

        expect(input.attributes('step')).toBe('0.01')
        expect(input.attributes('min')).toBe('0')

        await input.setValue('1.5')
        await input.trigger('keydown', {key: 'Enter'})
        await flushPromises()

        expect(fetchMock).not.toHaveBeenCalled()

        await cell(wrapper, 0, 'hours').find('[data-cell-trigger]').trigger('click')

        input = cell(wrapper, 0, 'hours').find('input')

        await input.setValue('2.25')
        await input.trigger('keydown', {key: 'Enter'})
        await flushPromises()

        expect(sentBody()).toEqual({id: 1, column: 'hours', value: 2.25})

        wrapper.unmount()
    })

    it('rolls back and shows the validation message on a 422', async () => {
        fetchMock.mockResolvedValue(jsonResponse(422, {message: 'Invalid.', errors: {value: ['The title field is required.']}}))

        const wrapper = mount(TableBuilder, {props: {table: tableData()}, attachTo: document.body})

        await cell(wrapper, 0, 'title').find('[data-cell-trigger]').trigger('click')

        const input = cell(wrapper, 0, 'title').find('input')

        await input.setValue('')
        await input.trigger('keydown', {key: 'Enter'})
        await flushPromises()

        expect(cell(wrapper, 0, 'title').find('[data-cell-trigger]').text()).toContain('Write & test')
        expect(cell(wrapper, 0, 'title').find('[data-cell-error]').text()).toBe('The title field is required.')
        expect(router.reload).not.toHaveBeenCalled()

        wrapper.unmount()
    })

    it('saves a toggle at once and rolls it back when it is forbidden', async () => {
        fetchMock.mockResolvedValue(jsonResponse(403, {message: 'This action is unauthorized.'}))

        const wrapper = mount(TableBuilder, {props: {table: tableData()}})

        const toggle = cell(wrapper, 0, 'done').find('[role="switch"]')

        expect(toggle.attributes('aria-checked')).toBe('true')

        await toggle.trigger('click')
        await flushPromises()

        expect(sentBody()).toEqual({id: 1, column: 'done', value: false})
        expect(cell(wrapper, 0, 'done').find('[role="switch"]').attributes('aria-checked')).toBe('true')
        expect(cell(wrapper, 0, 'done').find('[data-cell-error]').text()).toBe('Not allowed.')
    })

    it('saves a select option on change', async () => {
        fetchMock.mockResolvedValue(jsonResponse(200, {updated: true, value: 'done', display: 'Done', editable: true}))

        const table = tableData({
            columns: [column('status', editor('select', {options: [{value: 'open', label: 'Open'}, {value: 'done', label: 'Done'}]}))],
            data: [{id: 7, status: 'Open', __editable: {status: 'open'}}],
        })

        const wrapper = mount(TableBuilder, {props: {table}, attachTo: document.body})

        await cell(wrapper, 0, 'status').find('[data-cell-trigger]').trigger('click')
        await cell(wrapper, 0, 'status').find('select').setValue('done')
        await flushPromises()

        expect(sentBody()).toEqual({id: 7, column: 'status', value: 'done'})
        expect(cell(wrapper, 0, 'status').text()).toContain('Done')

        wrapper.unmount()
    })
})
