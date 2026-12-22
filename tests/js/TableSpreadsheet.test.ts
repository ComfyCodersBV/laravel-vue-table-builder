import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import {router} from '@inertiajs/vue3'
import {flushPromises, mount, type VueWrapper} from '@vue/test-utils'
import TableBuilder from '../../resources/js/components/TableBuilder.vue'
import type {CellEditor, Column, TableData} from '../../resources/js/types/table-builder'

const page = vi.hoisted(() => ({props: {} as Record<string, unknown>}))

vi.mock('@inertiajs/vue3', () => ({
    router: {get: vi.fn(), reload: vi.fn(), post: vi.fn(), visit: vi.fn(), replace: vi.fn()},
    usePage: () => page,
}))

function editor(type: CellEditor['type'], overrides: Partial<CellEditor> = {}): CellEditor {
    return {type, options: [], decimals: 0, min: null, max: null, step: null, placeholder: null, nullable: true, ...overrides}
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

const STATUS = editor('select', {options: [{value: 'open', label: 'Open'}, {value: 'done', label: 'Done'}]})

function tableData(overrides: Partial<TableData> = {}): TableData {
    return {
        name: 'tasks',
        layout: 'spreadsheet',
        defaultLayout: 'spreadsheet',
        data: [
            {id: 1, title: 'Write', hours: '1.50', status: 'Open', done: true, __editable: {title: 'Write', hours: '1.50', status: 'open', done: true}},
            {id: 2, title: 'Test', hours: '2.00', status: 'Done', done: false, __editable: {title: 'Test', hours: '2.00', status: 'done', done: false}},
            {id: 3, title: 'Locked', hours: '3.00', status: 'Open', done: false},
        ],
        columns: [
            column('title', editor('text', {nullable: false})),
            column('hours', editor('number', {decimals: 2})),
            column('status', STATUS),
            column('done', editor('toggle', {nullable: false})),
        ],
        filters: [],
        searchInputs: {},
        perPageOptions: [],
        defaultSort: '',
        bulkActions: [],
        rowLinks: [],
        rowLinkType: '',
        rowLinkTarget: '_self',
        inlineEdit: {url: '/table/update-cell?signature=abc', batchUrl: '/table/update-cells?signature=abc', batchLimit: 500},
        ...overrides,
    } as unknown as TableData
}

function jsonResponse(status: number, body: unknown): Response {
    return new Response(JSON.stringify(body), {status, headers: {'Content-Type': 'application/json'}})
}

const fetchMock = vi.fn()

let wrapper: VueWrapper | null = null

beforeEach(() => {
    page.props = {
        vue_table_builder_table_translations: {
            row: 'row',
            inline_edit: {edit: 'Edit :column', error: 'Saving failed.', forbidden: 'Not allowed.', not_found: 'Gone.'},
            spreadsheet: {
                label: 'Spreadsheet',
                saved: ':count saved.',
                copied: ':count copied.',
                skipped: ':count skipped.',
                too_many: 'At most :limit.',
                failed: 'Nothing saved.',
                open_row: 'Open row :number',
            },
        },
    }

    fetchMock.mockReset()
    vi.stubGlobal('fetch', fetchMock)
    vi.mocked(router.reload).mockClear()
    vi.mocked(router.visit).mockClear()
    vi.mocked(router.get).mockClear()
})

afterEach(() => {
    wrapper?.unmount()
    wrapper = null
    vi.unstubAllGlobals()
})

function mountSheet(table: TableData = tableData()): VueWrapper {
    wrapper = mount(TableBuilder, {props: {table}, attachTo: document.body})

    return wrapper
}

function cell(sheet: VueWrapper, row: number, column: number) {
    return sheet.find(`[data-cell="${row}:${column}"]`)
}

function activeCell(sheet: VueWrapper): string | undefined {
    return sheet.find('[role="gridcell"][tabindex="0"]').attributes('data-cell')
}

async function press(sheet: VueWrapper, key: string, options: Record<string, unknown> = {}): Promise<void> {
    await sheet.find('[role="grid"]').trigger('keydown', {key, ...options})
    await flushPromises()
}

function clipboardEvent(type: 'copy' | 'paste', text = ''): {event: Event, data: Map<string, string>} {
    const data = new Map<string, string>([['text/plain', text]])
    const event = new Event(type, {bubbles: true, cancelable: true})

    Object.defineProperty(event, 'clipboardData', {
        value: {
            getData: (format: string) => data.get(format) ?? '',
            setData: (format: string, value: string) => data.set(format, value),
        },
    })

    return {event, data}
}

function sentChanges(call = 0): unknown {
    return JSON.parse(fetchMock.mock.calls[call][1].body).changes
}

describe('spreadsheet layout', () => {
    it('renders a grid with read-only cells marked', () => {
        const sheet = mountSheet()

        expect(sheet.find('[role="grid"]').attributes('aria-label')).toBe('Spreadsheet')
        expect(cell(sheet, 0, 0).attributes('aria-readonly')).toBeUndefined()
        expect(cell(sheet, 2, 0).attributes('aria-readonly')).toBe('true')
        expect(cell(sheet, 2, 0).classes()).toContain('text-muted-foreground')
        expect(activeCell(sheet)).toBe('0:0')
    })

    it('treats every cell as read-only without a batch url', () => {
        const sheet = mountSheet(tableData({inlineEdit: {url: '/table/update-cell?signature=abc'}}))

        expect(sheet.findAll('[role="gridcell"]').every((gridCell) => gridCell.attributes('aria-readonly') === 'true')).toBe(true)
    })

    it('moves the active cell with arrows, tab, enter, home and end', async () => {
        const sheet = mountSheet()

        await press(sheet, 'ArrowRight')
        expect(activeCell(sheet)).toBe('0:1')

        await press(sheet, 'ArrowDown')
        expect(activeCell(sheet)).toBe('1:1')

        await press(sheet, 'End')
        expect(activeCell(sheet)).toBe('1:3')

        await press(sheet, 'Tab')
        expect(activeCell(sheet)).toBe('2:0')

        await press(sheet, 'Tab', {shiftKey: true})
        expect(activeCell(sheet)).toBe('1:3')

        await press(sheet, 'Home', {ctrlKey: true})
        expect(activeCell(sheet)).toBe('0:0')

        await press(sheet, 'Enter', {shiftKey: true})
        expect(activeCell(sheet)).toBe('0:0')

        await press(sheet, 'ArrowDown', {ctrlKey: true})
        expect(activeCell(sheet)).toBe('2:0')

        await press(sheet, 'Enter')
        expect(activeCell(sheet)).toBe('2:0')
        expect(sheet.find('[data-spreadsheet-editor]').exists()).toBe(false)
    })

    it('selects a range with shift and arrows', async () => {
        const sheet = mountSheet()

        await press(sheet, 'ArrowRight', {shiftKey: true})
        await press(sheet, 'ArrowDown', {shiftKey: true})

        const selected = sheet.findAll('[role="gridcell"][aria-selected="true"]').map((gridCell) => gridCell.attributes('data-cell'))

        expect(selected).toEqual(['0:0', '0:1', '1:0', '1:1'])
        expect(activeCell(sheet)).toBe('0:0')
    })

    it('starts editing with the typed character and saves through the batch endpoint', async () => {
        fetchMock.mockResolvedValue(jsonResponse(200, {updated: true, cells: [{id: 1, column: 'title', value: 'Xyz', display: 'XYZ', editable: true}]}))

        const sheet = mountSheet()

        await press(sheet, 'X')

        const input = sheet.find('[data-spreadsheet-editor]')

        expect((input.element as HTMLInputElement).value).toBe('X')

        await input.setValue('Xyz')
        await input.trigger('keydown', {key: 'Enter'})
        await flushPromises()

        expect(fetchMock.mock.calls[0][0]).toBe('/table/update-cells?signature=abc')
        expect(sentChanges()).toEqual([{id: 1, column: 'title', value: 'Xyz'}])
        expect(cell(sheet, 0, 0).text()).toBe('XYZ')
        expect(activeCell(sheet)).toBe('1:0')
        expect(sheet.emitted('cell-updated')?.[0]?.[0]).toMatchObject({key: 1, column: 'title', value: 'Xyz'})
        expect(router.reload).toHaveBeenCalledTimes(1)
    })

    it('opens the editor on F2 with the raw value and cancels on escape', async () => {
        const sheet = mountSheet()

        await press(sheet, 'ArrowRight')
        await press(sheet, 'F2')

        const input = sheet.find('[data-spreadsheet-editor]')

        expect((input.element as HTMLInputElement).value).toBe('1.50')

        await input.setValue('9')
        await input.trigger('keydown', {key: 'Escape'})
        await flushPromises()

        expect(fetchMock).not.toHaveBeenCalled()
        expect(sheet.find('[data-spreadsheet-editor]').exists()).toBe(false)
        expect(cell(sheet, 0, 1).text()).toBe('1.50')
    })

    it('toggles a boolean cell with space', async () => {
        fetchMock.mockResolvedValue(jsonResponse(200, {updated: true, cells: [{id: 1, column: 'done', value: false, display: false, editable: true}]}))

        const sheet = mountSheet()

        await press(sheet, 'End')
        await press(sheet, ' ')

        expect(sentChanges()).toEqual([{id: 1, column: 'done', value: false}])
        expect(cell(sheet, 0, 3).find('[role="switch"]').attributes('aria-checked')).toBe('false')
    })

    it('empties only the cells that may be empty on delete', async () => {
        fetchMock.mockResolvedValue(jsonResponse(200, {updated: true, cells: [{id: 1, column: 'hours', value: null, display: '', editable: true}]}))

        const sheet = mountSheet()

        await press(sheet, 'ArrowRight', {shiftKey: true})
        await press(sheet, 'Delete')

        expect(sentChanges()).toEqual([{id: 1, column: 'hours', value: null}])
        expect(sheet.find('[data-spreadsheet-status]').text()).toBe('1 saved. 1 skipped.')
    })

    it('copies the selected range as tab separated values', async () => {
        const sheet = mountSheet()

        await press(sheet, 'ArrowRight', {shiftKey: true})
        await press(sheet, 'ArrowRight', {shiftKey: true})
        await press(sheet, 'ArrowDown', {shiftKey: true})

        const {event, data} = clipboardEvent('copy')

        document.dispatchEvent(event)
        await flushPromises()

        expect(event.defaultPrevented).toBe(true)
        expect(data.get('text/plain')).toBe('Write\t1.50\tOpen\nTest\t2.00\tDone')
        expect(sheet.find('[data-spreadsheet-status]').text()).toBe('6 copied.')
    })

    it('pastes a range into the editable cells and skips the read-only ones', async () => {
        fetchMock.mockResolvedValue(jsonResponse(200, {
            updated: true,
            cells: [
                {id: 2, column: 'title', value: 'A', display: 'A', editable: true},
                {id: 2, column: 'hours', value: 4, display: '4.00', editable: true},
            ],
        }))

        const sheet = mountSheet()

        await press(sheet, 'ArrowDown')

        document.dispatchEvent(clipboardEvent('paste', 'A\t4\nB\t5\n').event)
        await flushPromises()

        expect(sentChanges()).toEqual([
            {id: 2, column: 'title', value: 'A'},
            {id: 2, column: 'hours', value: 4},
        ])
        expect(cell(sheet, 1, 1).text()).toBe('4.00')
        expect(sheet.find('[data-spreadsheet-status]').text()).toBe('2 saved. 2 skipped.')
        expect(sheet.findAll('[role="gridcell"][aria-selected="true"]').map((gridCell) => gridCell.attributes('data-cell')))
            .toEqual(['1:0', '1:1', '2:0', '2:1'])
    })

    it('fills a selected range with a single pasted value', async () => {
        fetchMock.mockResolvedValue(jsonResponse(200, {updated: true, cells: []}))

        const sheet = mountSheet()

        await press(sheet, 'ArrowRight')
        await press(sheet, 'ArrowDown', {shiftKey: true})

        document.dispatchEvent(clipboardEvent('paste', '7,25').event)
        await flushPromises()

        expect(sentChanges()).toEqual([
            {id: 1, column: 'hours', value: 7.25},
            {id: 2, column: 'hours', value: 7.25},
        ])
    })

    it('rolls the whole paste back and marks the invalid cell on a 422', async () => {
        fetchMock.mockResolvedValue(jsonResponse(422, {
            message: 'Invalid.',
            errors: {'changes.1.value': ['The status field must be an option.']},
        }))

        const sheet = mountSheet()

        await press(sheet, 'ArrowRight')

        document.dispatchEvent(clipboardEvent('paste', '8\tMaybe').event)
        await flushPromises()

        expect(sentChanges()).toEqual([
            {id: 1, column: 'hours', value: 8},
            {id: 1, column: 'status', value: 'Maybe'},
        ])
        expect(cell(sheet, 0, 1).text()).toBe('1.50')
        expect(cell(sheet, 0, 2).text()).toBe('Open')
        expect(cell(sheet, 0, 2).attributes('aria-invalid')).toBe('true')
        expect(cell(sheet, 0, 1).attributes('aria-invalid')).toBeUndefined()
        expect(sheet.find('[data-spreadsheet-status]').text()).toBe('Nothing saved.')
        expect(router.reload).not.toHaveBeenCalled()

        await press(sheet, 'ArrowRight')

        expect(sheet.find('[data-spreadsheet-status]').text()).toBe('The status field must be an option.')
    })

    it('skips the cells of a paste that is still being saved', async () => {
        fetchMock.mockReturnValue(new Promise(() => {}))

        const sheet = mountSheet()

        await press(sheet, 'ArrowLeft')

        document.dispatchEvent(clipboardEvent('paste', 'A').event)
        await flushPromises()

        document.dispatchEvent(clipboardEvent('paste', 'B\t2').event)
        await flushPromises()

        expect(fetchMock).toHaveBeenCalledTimes(2)
        expect(sentChanges(1)).toEqual([{id: 1, column: 'hours', value: 2}])
    })

    it('refuses a paste above the batch limit without sending it', async () => {
        const sheet = mountSheet(tableData({inlineEdit: {url: '/u', batchUrl: '/b', batchLimit: 1}}))

        await press(sheet, 'ArrowLeft')

        document.dispatchEvent(clipboardEvent('paste', 'A\t1').event)
        await flushPromises()

        expect(fetchMock).not.toHaveBeenCalled()
        expect(sheet.find('[data-spreadsheet-status]').text()).toBe('At most 1.')
    })

    it('ignores the clipboard while the focus is outside the grid', async () => {
        mountSheet()

        const outside = document.createElement('input')

        document.body.appendChild(outside)
        outside.focus()

        const {event} = clipboardEvent('paste', 'A')

        document.dispatchEvent(event)
        await flushPromises()

        expect(event.defaultPrevented).toBe(false)
        expect(fetchMock).not.toHaveBeenCalled()

        outside.remove()
    })

    it('numbers the rows from the first row of the page', () => {
        const sheet = mountSheet()

        expect(sheet.findAll('[role="rowheader"]').map((header) => header.text())).toEqual(['1', '2', '3'])
        expect(sheet.find('[role="grid"]').attributes('aria-colcount')).toBe('5')

        sheet.unmount()

        const paged = mountSheet(tableData({
            pagination: {current_page: 3, from: 51, to: 53, total: 53, per_page: 25, last_page: 3} as TableData['pagination'],
        }))

        expect(paged.findAll('[role="rowheader"]').map((header) => header.text())).toEqual(['51', '52', '53'])
    })

    it('links the row number only for rows with a row link', () => {
        const sheet = mountSheet(tableData({rowLinks: ['/tasks/1', null, '/tasks/3']}))
        const headers = sheet.findAll('[role="rowheader"]')

        expect(headers[0].find('a').attributes('href')).toBe('/tasks/1')
        expect(headers[0].find('a').attributes('aria-label')).toBe('Open row 1')
        expect(headers[0].find('a').attributes('tabindex')).toBe('0')
        expect(headers[1].find('a').exists()).toBe(false)
        expect(headers[1].text()).toBe('2')
        expect(headers[2].find('a').attributes('tabindex')).toBe('-1')
    })

    it('shows the row number as plain text without row links', () => {
        const sheet = mountSheet()

        expect(sheet.find('[data-spreadsheet-row-link]').exists()).toBe(false)
    })

    it('labels the row link with the row word when the open row translation is missing', () => {
        const translations = page.props.vue_table_builder_table_translations as {spreadsheet: Record<string, string>}

        delete translations.spreadsheet.open_row

        const sheet = mountSheet(tableData({rowLinks: ['/tasks/1', null, null]}))

        expect(sheet.find('[data-spreadsheet-row-link]').attributes('aria-label')).toBe('row 1')
    })

    it('keeps the row header out of the selection and the keyboard navigation', async () => {
        const sheet = mountSheet(tableData({rowLinks: ['/tasks/1', '/tasks/2', '/tasks/3']}))

        await press(sheet, 'ArrowLeft')
        expect(activeCell(sheet)).toBe('0:0')

        await press(sheet, 'a', {ctrlKey: true})
        expect(sheet.findAll('[role="rowheader"][aria-selected]')).toHaveLength(0)
        expect(sheet.findAll('[role="gridcell"][aria-selected="true"]')).toHaveLength(12)

        await press(sheet, 'Escape')
        await sheet.findAll('[role="rowheader"]')[2].trigger('mousedown', {button: 0})
        expect(activeCell(sheet)).toBe('0:0')

        const link = sheet.find('[data-spreadsheet-row-link]')

        await link.trigger('keydown', {key: 'ArrowDown'})
        await link.trigger('keydown', {key: 'Delete'})
        await flushPromises()
        expect(activeCell(sheet)).toBe('0:0')
        expect(fetchMock).not.toHaveBeenCalled()

        ;(link.element as HTMLElement).focus()

        const {event} = clipboardEvent('paste', 'A')

        document.dispatchEvent(event)
        await flushPromises()

        expect(event.defaultPrevented).toBe(false)
        expect(fetchMock).not.toHaveBeenCalled()
    })

    it('leaves shift tab on the first column to the row link of that row', async () => {
        const linked = mountSheet(tableData({rowLinks: ['/tasks/1', '/tasks/2', null]}))

        const shiftTab = async (): Promise<KeyboardEvent> => {
            const event = new KeyboardEvent('keydown', {key: 'Tab', shiftKey: true, bubbles: true, cancelable: true})

            linked.find('[role="grid"]').element.dispatchEvent(event)
            await flushPromises()

            return event
        }

        await press(linked, 'ArrowDown')
        expect((await shiftTab()).defaultPrevented).toBe(false)
        expect(activeCell(linked)).toBe('1:0')

        await press(linked, 'ArrowDown')
        expect((await shiftTab()).defaultPrevented).toBe(true)
        expect(activeCell(linked)).toBe('1:3')
    })

    it('leaves enter on a sort button to the button, so it sorts', async () => {
        const sheet = mountSheet(tableData({
            columns: [
                {...column('title', editor('text')), sortable: true},
                column('hours', editor('number', {decimals: 2})),
            ],
        }))
        const sortButton = sheet.find('thead button')
        const event = new KeyboardEvent('keydown', {key: 'Enter', bubbles: true, cancelable: true})

        sortButton.element.dispatchEvent(event)
        await flushPromises()

        expect(event.defaultPrevented).toBe(false)
        expect(activeCell(sheet)).toBe('0:0')

        await sortButton.trigger('click')

        expect(router.get).toHaveBeenCalledTimes(1)
    })

    it('scrolls the active cell out from under the sticky header row and columns', async () => {
        const sheet = mountSheet(tableData({stickyFirstColumn: true}))
        const scroller = sheet.find('[data-spreadsheet-scroller]').element as HTMLElement
        const box = (left: number, top: number, right: number, bottom: number) => () => ({left, top, right, bottom, width: right - left, height: bottom - top, x: left, y: top, toJSON: () => ({})}) as DOMRect

        scroller.scrollTop = 100
        scroller.scrollLeft = 100
        sheet.find('thead').element.getBoundingClientRect = box(0, -100, 800, -64)
        sheet.find('thead [data-row-header-corner]').element.getBoundingClientRect = box(0, 0, 56, 36)
        sheet.find('thead [data-sticky-column]').element.getBoundingClientRect = box(56, 0, 200, 36)
        cell(sheet, 0, 1).element.getBoundingClientRect = box(150, 20, 250, 56)

        await press(sheet, 'ArrowRight')

        expect(scroller.scrollTop).toBe(84)
        expect(scroller.scrollLeft).toBe(50)
    })

    it('follows the row link like a row click in the list', async () => {
        const sheet = mountSheet(tableData({rowLinks: ['/tasks/1', null, null]}))
        const link = sheet.find('[data-spreadsheet-row-link]')

        await link.trigger('click', {ctrlKey: true})
        expect(router.visit).not.toHaveBeenCalled()

        await link.trigger('click')
        expect(router.visit).toHaveBeenCalledWith('/tasks/1')
    })

    it('sends the request of a row link with another method', async () => {
        const sheet = mountSheet(tableData({rowLinks: ['/tasks/1/start', null, null], rowLinkMethod: 'post'}))

        await sheet.find('button[data-spreadsheet-row-link]').trigger('click')

        expect(vi.mocked(router.visit).mock.calls[0][0]).toBe('/tasks/1/start')
        expect(vi.mocked(router.visit).mock.calls[0][1]).toMatchObject({method: 'post'})
    })

    it('opens a modal row link through the modal event', async () => {
        fetchMock.mockResolvedValue(jsonResponse(200, {title: 'Task 1'}))

        const opened = vi.fn()

        window.addEventListener('table-builder:open-modal', opened)

        const sheet = mountSheet(tableData({rowLinks: ['/tasks/1', null, null], rowLinkType: 'modal'}))

        await sheet.find('button[data-spreadsheet-row-link]').trigger('click')
        await flushPromises()

        expect(fetchMock.mock.calls[0][0]).toBe('/tasks/1')
        expect(opened).toHaveBeenCalledTimes(1)

        window.removeEventListener('table-builder:open-modal', opened)
    })

    it('offers the layouts of the toggle', () => {
        const sheet = mountSheet(tableData({layout: 'table', defaultLayout: 'table', layoutToggle: true, layouts: ['table', 'spreadsheet']}))

        expect(sheet.findAll('[data-layout-toggle] [data-layout]').map((button) => button.attributes('data-layout'))).toEqual(['table', 'spreadsheet'])
        expect(sheet.find('[role="grid"]').exists()).toBe(false)
    })
})
