import {describe, expect, it, vi} from 'vitest'
import {mount} from '@vue/test-utils'
import TableBuilder from '../../resources/js/components/TableBuilder.vue'
import {draggedRowKeys, readDraggedRowKeys, TABLE_BUILDER_ROWS_MIME} from '../../resources/js/lib/row-drag'
import type {Column, TableData} from '../../resources/js/types/table-builder'

const page = vi.hoisted(() => ({props: {} as Record<string, unknown>}))

vi.mock('@inertiajs/vue3', () => ({
    router: {get: vi.fn(), reload: vi.fn(), post: vi.fn(), visit: vi.fn(), replace: vi.fn()},
    usePage: () => page,
}))

function column(key: string): Column {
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
    }
}

function tableData(overrides: Record<string, unknown> = {}): TableData {
    return {
        name: 'messages',
        data: [{id: 1, subject: 'First'}, {id: 2, subject: 'Second'}, {id: 3, subject: 'Third'}],
        columns: [column('subject')],
        filters: [],
        searchInputs: {},
        perPageOptions: [],
        defaultSort: '',
        bulkActions: [{key: '0', label: 'Move', url: '/bulk', confirm: false, confirmText: '', confirmButton: '', cancelButton: '', requirePassword: false}],
        rowLinks: [],
        rowLinkType: '',
        rowLinkTarget: '_self',
        ...overrides,
    } as unknown as TableData
}

function dataTransfer() {
    const data = new Map<string, string>()

    return {
        effectAllowed: '',
        get types() {
            return Array.from(data.keys())
        },
        setData: vi.fn((type: string, value: string) => data.set(type, value)),
        getData: (type: string) => data.get(type) ?? '',
        setDragImage: vi.fn(),
    }
}

function flush(): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, 0))
}

describe.each(['table', 'grid'])('TableBuilder draggable rows in the %s layout', (layout) => {
    const rowSelector = layout === 'grid' ? '[data-testid="table-tile"]' : '[data-testid="table-row"]'

    it('drags only the row itself when it is not selected', async () => {
        const wrapper = mount(TableBuilder, {props: {table: tableData({layout}), draggableRows: true}})

        await wrapper.findAll(rowSelector)[0].findAll('[role="checkbox"]')[0].trigger('click')
        await flush()

        const transfer = dataTransfer()

        await wrapper.findAll(rowSelector)[1].trigger('dragstart', {dataTransfer: transfer})

        expect(readDraggedRowKeys(transfer as unknown as DataTransfer)).toEqual([2])
        expect(wrapper.emitted('row-drag-start')![0][0]).toMatchObject({keys: [2], rows: [{id: 2, subject: 'Second'}]})
    })

    it('drags every selected row when the dragged row is selected', async () => {
        const wrapper = mount(TableBuilder, {props: {table: tableData({layout}), draggableRows: true}})

        await wrapper.findAll(rowSelector)[0].findAll('[role="checkbox"]')[0].trigger('click')
        await wrapper.findAll(rowSelector)[2].findAll('[role="checkbox"]')[0].trigger('click')
        await flush()

        const transfer = dataTransfer()

        await wrapper.findAll(rowSelector)[2].trigger('dragstart', {dataTransfer: transfer})

        expect(transfer.setData).toHaveBeenCalledWith(TABLE_BUILDER_ROWS_MIME, JSON.stringify([1, 3]))
        expect(wrapper.emitted('row-drag-start')![0][0]).toMatchObject({keys: [1, 3], rows: [{id: 1}, {id: 3}]})

        await wrapper.findAll(rowSelector)[2].trigger('dragend')

        expect(wrapper.emitted('row-drag-end')![0][0]).toMatchObject({keys: [1, 3]})
    })

    it('keeps the dragged rows dimmed when a poll returns the same rows and clears them when the rows change', async () => {
        const wrapper = mount(TableBuilder, {props: {table: tableData({layout}), draggableRows: true}})

        await wrapper.findAll(rowSelector)[1].trigger('dragstart', {dataTransfer: dataTransfer()})

        expect(wrapper.findAll(rowSelector)[1].classes()).toContain('opacity-50')

        await wrapper.setProps({table: tableData({layout, data: [{id: 1, subject: 'First'}, {id: 2, subject: 'Second'}, {id: 3, subject: 'Third'}]})})
        await flush()

        expect(wrapper.findAll(rowSelector)[1].classes()).toContain('opacity-50')

        await wrapper.setProps({table: tableData({layout, data: [{id: 1, subject: 'First'}, {id: 3, subject: 'Third'}]})})
        await flush()

        expect(wrapper.findAll(rowSelector).some((row) => row.classes().includes('opacity-50'))).toBe(false)
    })

    it('drags only the selected rows of the current page after selecting rows on another page', async () => {
        const wrapper = mount(TableBuilder, {props: {table: tableData({layout}), draggableRows: true}})

        await wrapper.findAll(rowSelector)[0].findAll('[role="checkbox"]')[0].trigger('click')
        await flush()

        await wrapper.setProps({table: tableData({layout, data: [{id: 4, subject: 'Fourth'}, {id: 5, subject: 'Fifth'}]})})
        await flush()

        await wrapper.findAll(rowSelector)[1].findAll('[role="checkbox"]')[0].trigger('click')
        await flush()

        const transfer = dataTransfer()

        await wrapper.findAll(rowSelector)[1].trigger('dragstart', {dataTransfer: transfer})

        expect(readDraggedRowKeys(transfer as unknown as DataTransfer)).toEqual([5])
    })

    it('leaves rows undraggable without the prop', async () => {
        const wrapper = mount(TableBuilder, {props: {table: tableData({layout})}})

        await wrapper.findAll(rowSelector)[0].trigger('dragstart', {dataTransfer: dataTransfer()})

        expect(wrapper.findAll(rowSelector)[0].attributes('draggable')).toBeUndefined()
        expect(wrapper.emitted('row-drag-start')).toBeUndefined()
    })

    it('ignores a drag that starts on a link inside the row', async () => {
        const wrapper = mount(TableBuilder, {props: {table: tableData({layout, rowLinks: ['/messages/1', '/messages/2', '/messages/3']}), draggableRows: true}})
        const transfer = dataTransfer()

        await wrapper.findAll(rowSelector)[0].find('a[data-row-link]').trigger('dragstart', {dataTransfer: transfer})

        expect(transfer.types).not.toContain(TABLE_BUILDER_ROWS_MIME)
        expect(wrapper.emitted('row-drag-start')).toBeUndefined()
    })

    it('ignores a drag that starts on an element marked data-no-row-drag', async () => {
        const wrapper = mount(TableBuilder, {
            props: {table: tableData({layout}), draggableRows: true},
            slots: {'cell-subject': '<span data-no-row-drag>subject</span>', tile: '<span data-no-row-drag>subject</span>'},
        })
        const transfer = dataTransfer()

        await wrapper.findAll(rowSelector)[0].find('[data-no-row-drag]').trigger('mousedown')
        await wrapper.findAll(rowSelector)[0].trigger('dragstart', {dataTransfer: transfer})

        expect(transfer.types).not.toContain(TABLE_BUILDER_ROWS_MIME)
        expect(wrapper.emitted('row-drag-start')).toBeUndefined()
    })
})

describe('draggedRowKeys', () => {
    it('drags only the selected rows of the current page, in page order', () => {
        expect(draggedRowKeys(3, true, [9, 3, 1], [1, 2, 3])).toEqual([1, 3])
    })
})

describe('TableBuilder draggable rows next to reordering', () => {
    it('keeps the reorder handles and leaves the rows undraggable', async () => {
        const wrapper = mount(TableBuilder, {props: {table: tableData(), draggableRows: true, reorderable: true}})
        const transfer = dataTransfer()

        await wrapper.findAll('[data-reorder-handle]')[0].trigger('dragstart', {dataTransfer: transfer})
        await wrapper.findAll('[data-testid="table-row"]')[2].trigger('drop')

        expect(wrapper.findAll('[data-testid="table-row"]')[0].attributes('draggable')).toBeUndefined()
        expect(wrapper.emitted('row-drag-start')).toBeUndefined()
        expect(transfer.types).not.toContain(TABLE_BUILDER_ROWS_MIME)
        expect(wrapper.emitted('reorder')).toEqual([[{from: 0, to: 2, row: {id: 1, subject: 'First'}}]])
    })
})

describe('readDraggedRowKeys', () => {
    it('ignores a payload that is not a list of keys', () => {
        const transfer = dataTransfer()

        transfer.setData(TABLE_BUILDER_ROWS_MIME, '{"id":1}')

        expect(readDraggedRowKeys(transfer as unknown as DataTransfer)).toEqual([])
    })
})
