import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import {router} from '@inertiajs/vue3'
import {mount} from '@vue/test-utils'
import {defineComponent, h} from 'vue'
import TableBuilder from '../../resources/js/components/TableBuilder.vue'
import {registerConfirmHandler} from '../../resources/js/lib/confirm-handler'
import {registerRowActionIcons} from '../../resources/js/lib/row-action-icons'
import type {Column, RowAction, TableData} from '../../resources/js/types/table-builder'

const page = vi.hoisted(() => ({props: {} as Record<string, unknown>}))

vi.mock('@inertiajs/vue3', () => ({
    router: {get: vi.fn(), reload: vi.fn(), post: vi.fn(), visit: vi.fn()},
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

function tableData(): TableData {
    return {
        name: 'lines',
        data: [{id: 'a', name: 'First'}, {id: 'b', name: 'Second'}, {id: 'c', name: 'Third'}],
        columns: [column('name')],
        filters: [],
        searchInputs: {},
        perPageOptions: [],
        defaultSort: '',
        bulkActions: [],
        rowLinks: [],
        rowLinkType: '',
        rowLinkTarget: '_self',
    } as unknown as TableData
}

function dataTransfer() {
    return {effectAllowed: '', setData: vi.fn(), setDragImage: vi.fn()}
}

describe('TableBuilder rows', () => {
    it('emits the source and target position when a row is dropped on another', async () => {
        const wrapper = mount(TableBuilder, {props: {table: tableData(), reorderable: true}})

        const handles = wrapper.findAll('[data-reorder-handle]')
        const rows = wrapper.findAll('tbody tr')

        await handles[0].trigger('dragstart', {dataTransfer: dataTransfer()})
        await rows[2].trigger('dragover')
        await rows[2].trigger('drop')

        expect(wrapper.emitted('reorder')).toEqual([[{from: 0, to: 2, row: {id: 'a', name: 'First'}}]])
    })

    it('does not emit when a row is dropped on itself', async () => {
        const wrapper = mount(TableBuilder, {props: {table: tableData(), reorderable: true}})

        await wrapper.findAll('[data-reorder-handle]')[1].trigger('dragstart', {dataTransfer: dataTransfer()})
        await wrapper.findAll('tbody tr')[1].trigger('drop')

        expect(wrapper.emitted('reorder')).toBeUndefined()
    })

    it('renders no handles unless the table is reorderable', () => {
        const wrapper = mount(TableBuilder, {props: {table: tableData()}})

        expect(wrapper.findAll('[data-reorder-handle]')).toHaveLength(0)
    })

    it('renders the row-after slot under its row with the full row width', () => {
        const wrapper = mount(TableBuilder, {
            props: {table: tableData(), reorderable: true},
            slots: {
                actions: () => h('button', 'edit'),
                'row-after': ({row, colspan}: {row: any; colspan: number}) =>
                    h('tr', {class: 'nested'}, [h('td', {colspan}, `options of ${row.name}`)]),
            },
        })

        const rows = wrapper.findAll('tbody tr')

        expect(rows).toHaveLength(6)
        expect(rows[1].classes()).toContain('nested')
        expect(rows[1].text()).toBe('options of First')
        expect(rows[1].find('td').attributes('colspan')).toBe('3')
    })

    it('adds the classes returned by rowClass', () => {
        const wrapper = mount(TableBuilder, {
            props: {table: tableData(), rowClass: (row: any) => `status-${row.id}`},
        })

        expect(wrapper.findAll('tbody tr')[1].classes()).toContain('status-b')
    })

    it('emits row-click with the clicked row but not for clicks in the actions cell', async () => {
        const onRowClick = vi.fn()
        const wrapper = mount(TableBuilder, {
            props: {table: tableData(), onRowClick},
            slots: {actions: () => h('button', {class: 'action'}, 'edit')},
        })

        await wrapper.findAll('tbody tr')[1].find('td').trigger('click')
        await wrapper.findAll('.action')[0].trigger('click')

        expect(onRowClick).toHaveBeenCalledTimes(1)
        expect(onRowClick.mock.calls[0][0]).toMatchObject({row: {id: 'b', name: 'Second'}, index: 1})
        expect(wrapper.findAll('tbody tr')[1].classes()).toContain('cursor-pointer')
    })

    it('ignores clicks in an unclickable column behind the drag handle', async () => {
        const onRowClick = vi.fn()
        const table = tableData()
        table.columns = [column('name'), {...column('status'), clickable: false}]

        const wrapper = mount(TableBuilder, {props: {table, reorderable: true, onRowClick}})

        await wrapper.find('tbody tr [data-column-key="status"]').trigger('click')
        expect(onRowClick).not.toHaveBeenCalled()

        await wrapper.find('tbody tr [data-column-key="name"]').trigger('click')
        expect(onRowClick).toHaveBeenCalledTimes(1)
    })
})

function rowAction(overrides: Partial<RowAction> = {}): RowAction {
    return {
        key: 'edit',
        label: 'Edit',
        url: '/lines/a/edit',
        method: 'get',
        confirm: null,
        variant: 'outline',
        disabled: false,
        disabledReason: null,
        ...overrides,
    }
}

function flush(): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, 0))
}

describe('TableBuilder row actions', () => {
    beforeEach(() => {
        vi.mocked(router.visit).mockClear()
    })

    function tableWithActions(): TableData {
        const table = tableData()

        table.rowActions = [
            [rowAction(), rowAction({key: 'delete', label: 'Delete', url: '/lines/a', method: 'delete', variant: 'destructive', confirm: 'Delete this line?'})],
            [rowAction({url: '/lines/b/edit'}), rowAction({key: 'delete', label: 'Delete', url: '/lines/b', method: 'delete', disabled: true, disabledReason: 'Line is invoiced'})],
            [],
        ]

        return table
    }

    it('renders the server-side actions without an actions slot', () => {
        const wrapper = mount(TableBuilder, {props: {table: tableWithActions()}})

        const rows = wrapper.findAll('tbody tr')

        expect(rows[0].findAll('[data-row-action]').map((action) => action.text())).toEqual(['Edit', 'Delete'])
        expect(rows[0].find('a[data-row-action="edit"]').attributes('href')).toBe('/lines/a/edit')
        expect(rows[2].findAll('[data-row-action]')).toHaveLength(0)
    })

    it('renders a disabled action with its reason', () => {
        const wrapper = mount(TableBuilder, {props: {table: tableWithActions()}})

        const disabled = wrapper.findAll('tbody tr')[1].find('[data-row-action="delete"]')

        expect(disabled.attributes('disabled')).toBeDefined()
        expect(disabled.element.parentElement?.getAttribute('title')).toBe('Line is invoiced')
    })

    it('visits a get action through the router', async () => {
        const wrapper = mount(TableBuilder, {props: {table: tableWithActions()}})

        await wrapper.find('a[data-row-action="edit"]').trigger('click')
        await flush()

        expect(router.visit).toHaveBeenCalledWith('/lines/a/edit')
    })

    it('passes the visit options of a get action to the router', async () => {
        const table = tableData()

        table.rowActions = [
            [rowAction({key: 'call', label: 'Call', url: '/lines?call=a', visit: {replace: true, preserveState: true, preserveScroll: true, only: ['lines']}})],
            [],
            [],
        ]

        const wrapper = mount(TableBuilder, {props: {table}})

        await wrapper.find('a[data-row-action="call"]').trigger('click')
        await flush()

        expect(router.visit).toHaveBeenCalledWith('/lines?call=a', {replace: true, preserveState: true, preserveScroll: true, only: ['lines']})
    })

    it('lets the visit options of a non-get action override its default scroll preservation', async () => {
        const table = tableData()

        table.rowActions = [
            [rowAction({key: 'refresh', label: 'Refresh', url: '/lines/a/refresh', method: 'post', visit: {preserveScroll: false, only: ['lines']}})],
            [],
            [],
        ]

        const wrapper = mount(TableBuilder, {props: {table}})

        await wrapper.find('button[data-row-action="refresh"]').trigger('click')
        await flush()

        expect(router.visit).toHaveBeenCalledWith('/lines/a/refresh', expect.objectContaining({method: 'post', preserveScroll: false, only: ['lines']}))
    })

    it('asks for confirmation before running a delete action', async () => {
        const confirm = vi.fn(() => true)
        const wrapper = mount(TableBuilder, {props: {table: tableWithActions(), confirm}})

        await wrapper.find('button[data-row-action="delete"]').trigger('click')
        await flush()

        expect(confirm).toHaveBeenCalledWith('Delete this line?')
        expect(router.visit).toHaveBeenCalledWith('/lines/a', expect.objectContaining({method: 'delete'}))
    })

    it('asks each row the confirm text resolved for that row', async () => {
        const confirm = vi.fn(() => true)
        const table = tableData()

        table.rowActions = [
            [rowAction({key: 'disconnect', label: 'Disconnect', url: '/apps/claude', method: 'delete', confirm: 'Disconnect Claude?'})],
            [rowAction({key: 'disconnect', label: 'Disconnect', url: '/apps/chatgpt', method: 'delete', confirm: 'Disconnect ChatGPT?'})],
            [rowAction({key: 'disconnect', label: 'Disconnect', url: '/apps/local', method: 'delete'})],
        ]

        const wrapper = mount(TableBuilder, {props: {table, confirm}})
        const rows = wrapper.findAll('tbody tr')

        await rows[1].find('button[data-row-action="disconnect"]').trigger('click')
        await flush()

        expect(confirm).toHaveBeenCalledWith('Disconnect ChatGPT?')

        await rows[2].find('button[data-row-action="disconnect"]').trigger('click')
        await flush()

        expect(confirm).toHaveBeenCalledTimes(1)
        expect(router.visit).toHaveBeenLastCalledWith('/apps/local', expect.objectContaining({method: 'delete'}))
    })

    it('asks the registered confirm handler instead of the browser dialog', async () => {
        const handler = vi.fn(() => Promise.resolve(false))
        const browserConfirm = vi.fn(() => true)
        vi.stubGlobal('confirm', browserConfirm)
        registerConfirmHandler(handler)

        try {
            const wrapper = mount(TableBuilder, {props: {table: tableWithActions()}})

            await wrapper.find('button[data-row-action="delete"]').trigger('click')
            await flush()

            expect(handler).toHaveBeenCalledWith('Delete this line?')
            expect(browserConfirm).not.toHaveBeenCalled()
            expect(router.visit).not.toHaveBeenCalled()
        } finally {
            registerConfirmHandler(null)
            vi.unstubAllGlobals()
        }
    })

    it('runs a row action only after its own confirm dialog is accepted, and cancels on Escape', async () => {
        const nativeConfirm = vi.spyOn(window, 'confirm')
        const wrapper = mount(TableBuilder, {props: {table: tableWithActions()}, attachTo: document.body})

        await wrapper.find('button[data-row-action="delete"]').trigger('click')
        await flush()

        expect(document.body.querySelector('[data-confirm-dialog]')?.textContent).toContain('Delete this line?')
        expect(router.visit).not.toHaveBeenCalled()

        document.body.querySelector('[data-confirm-dialog]')?.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true}))
        await flush()

        expect(document.body.querySelector('[data-confirm-dialog]')).toBeNull()
        expect(router.visit).not.toHaveBeenCalled()

        await wrapper.find('button[data-row-action="delete"]').trigger('click')
        await flush()

        ;(document.body.querySelector('[data-confirm-dialog] [data-confirm-accept]') as HTMLButtonElement).click()
        await flush()

        expect(router.visit).toHaveBeenCalledTimes(1)
        expect(nativeConfirm).not.toHaveBeenCalled()

        nativeConfirm.mockRestore()
        wrapper.unmount()
    })

    it('does not run an action that is not confirmed', async () => {
        const wrapper = mount(TableBuilder, {props: {table: tableWithActions(), confirm: () => false}})

        await wrapper.find('button[data-row-action="delete"]').trigger('click')
        await flush()

        expect(router.visit).not.toHaveBeenCalled()
    })

    describe('while an action runs', () => {
        type VisitOptions = {onStart?: () => void, onFinish?: () => void, onError?: (errors: Record<string, string>) => void}

        let visitOptions: VisitOptions | null = null

        beforeEach(() => {
            visitOptions = null
            vi.mocked(router.visit).mockImplementation((_url, options) => {
                visitOptions = (options ?? {}) as VisitOptions
                visitOptions.onStart?.()
            })
        })

        afterEach(() => {
            vi.mocked(router.visit).mockReset()
            vi.unstubAllGlobals()
        })

        function runningTable(): TableData {
            const table = tableData()

            table.rowActions = [
                [rowAction(), rowAction({key: 'disable', label: 'Disable', url: '/lines/a/disable', method: 'put'})],
                [rowAction({key: 'disable', label: 'Disable', url: '/lines/b/disable', method: 'put'})],
                [],
            ]

            return table
        }

        it('sends one request for a double click and shows the clicked button as busy', async () => {
            const wrapper = mount(TableBuilder, {props: {table: runningTable()}})
            const button = wrapper.findAll('tbody tr')[0].find('button[data-row-action="disable"]')

            await button.trigger('click')
            await button.trigger('click')
            await flush()

            expect(router.visit).toHaveBeenCalledTimes(1)
            expect(button.attributes('disabled')).toBeDefined()
            expect(button.attributes('aria-busy')).toBe('true')
            expect(button.find('[data-row-action-spinner]').exists()).toBe(true)

            const otherRow = wrapper.findAll('tbody tr')[1].find('button[data-row-action="disable"]')
            const link = wrapper.find('a[data-row-action="edit"]')

            expect(otherRow.attributes('disabled')).toBeDefined()
            expect(otherRow.attributes('aria-busy')).toBeUndefined()
            expect(link.attributes('aria-disabled')).toBe('true')

            await link.trigger('click')
            await flush()

            expect(router.visit).toHaveBeenCalledTimes(1)

            visitOptions!.onFinish!()
            await flush()

            expect(button.attributes('disabled')).toBeUndefined()
            expect(button.attributes('aria-busy')).toBeUndefined()
            expect(button.find('[data-row-action-spinner]').exists()).toBe(false)
            expect(link.attributes('aria-disabled')).toBeUndefined()

            await button.trigger('click')
            await flush()

            expect(router.visit).toHaveBeenCalledTimes(2)
        })

        it('ignores the run function of the actions slot while an action runs', async () => {
            const table = runningTable()
            let run: (action: RowAction) => Promise<void> = () => Promise.resolve()

            mount(TableBuilder, {
                props: {table},
                slots: {
                    actions: (slotProps: {run: (action: RowAction) => Promise<void>}) => {
                        run = slotProps.run

                        return h('span')
                    },
                },
            })

            await Promise.all([run(table.rowActions![0][1]), run(table.rowActions![1][0])])

            expect(router.visit).toHaveBeenCalledTimes(1)

            visitOptions!.onFinish!()
            await run(table.rowActions![1][0])

            expect(router.visit).toHaveBeenCalledTimes(2)
        })

        it('asks once when the button is clicked again while the confirmation is open', async () => {
            let answer: (value: boolean) => void = () => {}
            const confirm = vi.fn(() => new Promise<boolean>((resolve) => {
                answer = resolve
            }))
            const table = runningTable()
            table.rowActions![0][1].confirm = 'Disable this line?'

            const wrapper = mount(TableBuilder, {props: {table, confirm}})
            const button = wrapper.find('button[data-row-action="disable"]')

            await button.trigger('click')
            await button.trigger('click')
            await flush()

            expect(confirm).toHaveBeenCalledTimes(1)
            expect(button.attributes('disabled')).toBeDefined()
            expect(button.attributes('aria-busy')).toBeUndefined()

            answer(true)
            await flush()

            expect(router.visit).toHaveBeenCalledTimes(1)
            expect(button.attributes('aria-busy')).toBe('true')
        })

        it('enables the buttons again when the confirmation is cancelled', async () => {
            const table = runningTable()
            table.rowActions![0][1].confirm = 'Disable this line?'

            const wrapper = mount(TableBuilder, {props: {table, confirm: () => Promise.resolve(false)}})
            const button = wrapper.find('button[data-row-action="disable"]')

            await button.trigger('click')
            await flush()

            expect(router.visit).not.toHaveBeenCalled()
            expect(button.attributes('disabled')).toBeUndefined()
            expect(button.attributes('aria-busy')).toBeUndefined()
        })

        it('releases the guard when the confirmation throws', async () => {
            const table = runningTable()
            table.rowActions![0][1].confirm = 'Disable this line?'

            let run: (action: RowAction) => Promise<void> = () => Promise.resolve()

            mount(TableBuilder, {
                props: {table, confirm: () => Promise.reject(new Error('Dialog failed'))},
                slots: {
                    actions: (slotProps: {run: (action: RowAction) => Promise<void>}) => {
                        run = slotProps.run

                        return h('span')
                    },
                },
            })

            await expect(run(table.rowActions![0][1])).rejects.toThrow('Dialog failed')
            await expect(run(table.rowActions![0][0])).resolves.toBeUndefined()

            expect(router.visit).toHaveBeenCalledWith('/lines/a/edit')
        })

        it('enables the buttons again and shows the error when the visit fails', async () => {
            const wrapper = mount(TableBuilder, {props: {table: runningTable()}})
            const button = wrapper.find('button[data-row-action="disable"]')

            await button.trigger('click')
            await flush()

            visitOptions!.onError!({line: 'The line is locked.'})
            visitOptions!.onFinish!()
            await flush()

            expect(wrapper.text()).toContain('The line is locked.')
            expect(button.attributes('disabled')).toBeUndefined()
            expect(button.attributes('aria-busy')).toBeUndefined()
        })

        it('enables the buttons again when the visit is cancelled before it starts', async () => {
            vi.mocked(router.visit).mockImplementation(() => {})
            const wrapper = mount(TableBuilder, {props: {table: runningTable()}})
            const button = wrapper.find('button[data-row-action="disable"]')

            await button.trigger('click')
            await flush()

            expect(router.visit).toHaveBeenCalledTimes(1)
            expect(button.attributes('disabled')).toBeUndefined()
        })

        it('guards the http transport until the request fails', async () => {
            let respond: (response: Response) => void = () => {}
            const fetchMock = vi.fn(() => new Promise<Response>((resolve) => {
                respond = resolve
            }))
            vi.stubGlobal('fetch', fetchMock)

            const table = runningTable()
            const fetcher = vi.fn().mockResolvedValue({data: table.data, rowActions: table.rowActions})
            const wrapper = mount(TableBuilder, {props: {table, transport: 'http', source: '/lines', fetcher}})
            await flush()

            const button = wrapper.find('button[data-row-action="disable"]')

            await button.trigger('click')
            await button.trigger('click')
            await flush()

            expect(fetchMock).toHaveBeenCalledTimes(1)
            expect(button.attributes('aria-busy')).toBe('true')

            respond(new Response('', {status: 500}))
            await flush()

            expect(button.attributes('disabled')).toBeUndefined()
            expect(button.attributes('aria-busy')).toBeUndefined()
        })
    })

    it('renders a download action as a plain link the browser follows itself', async () => {
        const table = tableData()
        table.rowActions = [[rowAction({key: 'pdf', label: 'PDF', url: '/lines/a/pdf', download: 'line-a.pdf'})], [], []]

        const wrapper = mount(TableBuilder, {props: {table}})
        const link = wrapper.find('a[data-row-action="pdf"]')
        let preventedByComponent: boolean | null = null

        link.element.addEventListener('click', (event) => {
            preventedByComponent = event.defaultPrevented
            event.preventDefault()
        })

        expect(link.attributes('href')).toBe('/lines/a/pdf')
        expect(link.attributes('download')).toBe('line-a.pdf')

        await link.trigger('click')
        await flush()

        expect(preventedByComponent).toBe(false)
        expect(router.visit).not.toHaveBeenCalled()
    })

    it('downloads through a temporary link once a download action is confirmed', async () => {
        const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
        const table = tableData()
        table.rowActions = [[rowAction({key: 'pdf', label: 'PDF', url: '/lines/a/pdf', download: true, confirm: 'Download?'})], [], []]

        const wrapper = mount(TableBuilder, {props: {table, confirm: () => true}})

        await wrapper.find('a[data-row-action="pdf"]').trigger('click')
        await flush()

        expect(click).toHaveBeenCalledTimes(1)
        expect((click.mock.contexts[0] as HTMLAnchorElement).getAttribute('href')).toBe('/lines/a/pdf')
        expect(router.visit).not.toHaveBeenCalled()

        click.mockRestore()
    })

    it('renders a new tab action as a link with target blank the browser follows itself', async () => {
        const table = tableData()
        table.rowActions = [[rowAction({key: 'preview', label: 'Preview', url: '/lines/a/preview', newTab: true}), rowAction()], [], []]

        const wrapper = mount(TableBuilder, {props: {table}})
        const link = wrapper.find('a[data-row-action="preview"]')
        let preventedByComponent: boolean | null = null

        link.element.addEventListener('click', (event) => {
            preventedByComponent = event.defaultPrevented
            event.preventDefault()
        })

        expect(link.attributes('href')).toBe('/lines/a/preview')
        expect(link.attributes('target')).toBe('_blank')
        expect(link.attributes('rel')).toBe('noopener')
        expect(wrapper.find('a[data-row-action="edit"]').attributes('target')).toBeUndefined()

        await link.trigger('click')
        await flush()

        expect(preventedByComponent).toBe(false)
        expect(router.visit).not.toHaveBeenCalled()
    })

    it('opens a new tab action in a new tab once it is confirmed', async () => {
        const open = vi.spyOn(window, 'open').mockImplementation(() => null)
        const table = tableData()
        table.rowActions = [[rowAction({key: 'preview', label: 'Preview', url: '/lines/a/preview', newTab: true, confirm: 'Open?'})], [], []]

        const wrapper = mount(TableBuilder, {props: {table, confirm: () => true}})

        await wrapper.find('a[data-row-action="preview"]').trigger('click')
        await flush()

        expect(open).toHaveBeenCalledWith('/lines/a/preview', '_blank', 'noopener')
        expect(router.visit).not.toHaveBeenCalled()

        open.mockRestore()
    })

    it('opens a new tab action in a new tab through the run function of the actions slot', async () => {
        const open = vi.spyOn(window, 'open').mockImplementation(() => null)
        const table = tableData()
        table.rowActions = [[rowAction({key: 'preview', label: 'Preview', url: '/lines/a/preview', newTab: true})], [], []]

        const wrapper = mount(TableBuilder, {
            props: {table},
            slots: {
                actions: `<template #actions="{actions, run}"><button v-for="action in actions" :key="action.key" data-slot-action @click="run(action)">{{ action.label }}</button></template>`,
            },
        })

        await wrapper.find('[data-slot-action]').trigger('click')
        await flush()

        expect(open).toHaveBeenCalledWith('/lines/a/preview', '_blank', 'noopener')
        expect(router.visit).not.toHaveBeenCalled()

        open.mockRestore()
    })

    it('opens nothing when the confirm question of a new tab action is declined', async () => {
        const open = vi.spyOn(window, 'open').mockImplementation(() => null)
        const table = tableData()
        table.rowActions = [[rowAction({key: 'preview', label: 'Preview', url: '/lines/a/preview', newTab: true, confirm: 'Open?'})], [], []]

        const wrapper = mount(TableBuilder, {props: {table, confirm: () => false}})

        await wrapper.find('a[data-row-action="preview"]').trigger('click')
        await flush()

        expect(open).not.toHaveBeenCalled()
        expect(router.visit).not.toHaveBeenCalled()

        open.mockRestore()
    })

    function icon(name: string) {
        return defineComponent({render: () => h('svg', {'data-icon': name})})
    }

    it('renders a registered icon before the label and hides it from screen readers', () => {
        registerRowActionIcons({'test-power': icon('test-power')})
        const table = tableData()
        table.rowActions = [
            [
                rowAction({icon: 'test-power'}),
                rowAction({key: 'enable', label: 'Enable', url: '/lines/a', method: 'put', icon: 'test-power'}),
                rowAction({key: 'stop', label: 'Stop', url: '/lines/a', method: 'put', icon: 'test-power', disabled: true, disabledReason: 'Busy'}),
                rowAction({key: 'pdf', label: 'PDF', url: '/lines/a/pdf', download: true, icon: 'test-power'}),
            ],
            [],
            [],
        ]

        const wrapper = mount(TableBuilder, {props: {table}})

        for (const key of ['edit', 'enable', 'stop', 'pdf']) {
            const action = wrapper.find(`[data-row-action="${key}"]`)
            const svg = action.find('svg[data-icon="test-power"]')

            expect(svg.exists()).toBe(true)
            expect(svg.attributes('aria-hidden')).toBe('true')
            expect(action.element.firstElementChild).toBe(svg.element)
        }

        expect(wrapper.find('[data-row-action="enable"]').text()).toBe('Enable')
    })

    it('takes the icons of the rowActionIcons prop over the registered ones', () => {
        registerRowActionIcons({'test-toggle': icon('registered')})
        const table = tableData()
        table.rowActions = [[rowAction({icon: 'test-toggle'})], [], []]

        const wrapper = mount(TableBuilder, {props: {table, rowActionIcons: {'test-toggle': icon('from-prop')}}})

        expect(wrapper.find('[data-row-action="edit"] svg').attributes('data-icon')).toBe('from-prop')
    })

    it('renders only the label for an action without an icon or with an unknown one', () => {
        const table = tableData()
        table.rowActions = [[rowAction(), rowAction({key: 'other', label: 'Other', icon: 'test-unknown'})], [], []]

        const wrapper = mount(TableBuilder, {props: {table}})

        expect(wrapper.find('[data-row-action="edit"] svg').exists()).toBe(false)
        expect(wrapper.find('[data-row-action="other"] svg').exists()).toBe(false)
        expect(wrapper.find('[data-row-action="other"]').text()).toBe('Other')
    })

    it('lets the actions slot override the rendering and receive the actions', () => {
        const wrapper = mount(TableBuilder, {
            props: {table: tableWithActions()},
            slots: {
                actions: ({actions}: {actions: RowAction[]}) => h('span', {class: 'custom'}, actions.map((action) => action.key).join(',')),
            },
        })

        expect(wrapper.findAll('[data-row-action]')).toHaveLength(0)
        expect(wrapper.findAll('.custom').map((cell) => cell.text())).toEqual(['edit,delete', 'edit,delete', ''])
    })
})

describe('TableBuilder empty state', () => {
    function emptyTable(overrides: Partial<TableData> = {}): TableData {
        return {...tableData(), data: [], ...overrides}
    }

    it('shows the generic text without configuration', () => {
        const wrapper = mount(TableBuilder, {props: {table: emptyTable()}})

        expect(wrapper.find('[data-empty-state]').text()).toBe('no_results')
    })

    it('shows the configured title and description', () => {
        const wrapper = mount(TableBuilder, {
            props: {table: emptyTable({emptyState: {title: 'No lines yet', description: 'Add the first line.'}})},
        })

        expect(wrapper.find('[data-empty-state]').text()).toBe('No lines yetAdd the first line.')
    })

    it('shows the filtered texts while a filter is active', () => {
        const wrapper = mount(TableBuilder, {
            props: {
                table: emptyTable({
                    filters: [{key: 'status', label: 'Status', options: {}, value: 'open', type: 'select'}],
                    emptyState: {title: 'No lines yet', filteredTitle: 'No lines match'},
                }),
            },
        })

        expect(wrapper.find('[data-empty-state]').text()).toBe('No lines match')
    })

    it('does not count the always active value of a toggle filter as filtered', () => {
        const wrapper = mount(TableBuilder, {
            props: {
                table: emptyTable({
                    filters: [{key: 'scope', label: 'Scope', options: {mine: 'Mine', all: 'Everyone'}, value: 'mine', type: 'select', toggle: true}],
                    emptyState: {title: 'No lines yet', filteredTitle: 'No lines match'},
                }),
            },
        })

        expect(wrapper.find('[data-empty-state]').text()).toBe('No lines yet')
    })

    it('lets the prop override the server texts', () => {
        const wrapper = mount(TableBuilder, {
            props: {table: emptyTable({emptyState: {title: 'Server'}}), emptyState: {title: 'Prop'}},
        })

        expect(wrapper.find('[data-empty-state]').text()).toBe('Prop')
    })

    it('renders the empty slot with the filtered state', () => {
        const wrapper = mount(TableBuilder, {
            props: {table: emptyTable({searchInputs: {global: {key: 'global', label: 'Search', value: 'zz'}}})},
            slots: {empty: ({filtered}: {filtered: boolean}) => h('em', filtered ? 'filtered' : 'empty')},
        })

        expect(wrapper.find('[data-empty-state] em').text()).toBe('filtered')
    })
})

describe('TableBuilder search placement', () => {
    const global = {global: {key: 'global', label: 'Search', value: ''}}

    it('keeps the search inline next to the filter button by default', () => {
        const wrapper = mount(TableBuilder, {props: {table: {...tableData(), searchInputs: global} as TableData}})

        const toolbar = wrapper.find('[data-search-placement]')

        expect(toolbar.attributes('data-search-placement')).toBe('inline')
        expect(toolbar.element.firstElementChild?.hasAttribute('data-table-search-wrapper')).toBe(false)
        expect(wrapper.findAll('[data-testid="table-search"]')).toHaveLength(1)
    })

    it('puts the search on its own full width row above the other controls when the table asks for it', () => {
        const wrapper = mount(TableBuilder, {props: {table: {...tableData(), searchInputs: global, searchPlacement: 'above'} as TableData}})

        const toolbar = wrapper.find('[data-search-placement]')

        expect(toolbar.attributes('data-search-placement')).toBe('above')
        expect(toolbar.element.firstElementChild?.hasAttribute('data-table-search-wrapper')).toBe(true)
        expect(toolbar.element.firstElementChild?.classList.contains('basis-full')).toBe(true)
        expect(wrapper.findAll('[data-testid="table-search"]')).toHaveLength(1)
    })

    it('ignores the above placement when the table has no global search', () => {
        const wrapper = mount(TableBuilder, {props: {table: {...tableData(), searchPlacement: 'above'} as TableData}})

        expect(wrapper.find('[data-search-placement]').attributes('data-search-placement')).toBe('inline')
    })
})

describe('TableBuilder density', () => {
    function classesOf(wrapper: ReturnType<typeof mount>, selector: string): string[] {
        return Array.from(wrapper.find(selector).element.classList)
    }

    it('keeps the normal padding when the table sets no density', () => {
        const wrapper = mount(TableBuilder, {props: {table: tableData()}})

        expect(classesOf(wrapper, 'tbody td')).toContain('p-4')
        expect(classesOf(wrapper, 'thead th')).toEqual(expect.arrayContaining(['h-12', 'px-4']))
    })

    it('renders smaller cells and headers when the table is compact', () => {
        const wrapper = mount(TableBuilder, {props: {table: {...tableData(), density: 'compact'} as TableData}})

        const cell = classesOf(wrapper, 'tbody td')
        const head = classesOf(wrapper, 'thead th')

        expect(cell).toEqual(expect.arrayContaining(['px-3', 'py-1.5']))
        expect(head).toEqual(expect.arrayContaining(['h-9', 'px-3']))
        expect(head).not.toContain('h-12')
        expect(head).not.toContain('px-4')
    })

    it('renders smaller row action buttons when the table is compact', () => {
        registerRowActionIcons({'test-compact': defineComponent({render: () => h('svg')})})
        const table = {...tableData(), density: 'compact'} as TableData
        table.rowActions = [[rowAction({icon: 'test-compact', iconOnly: true}), rowAction({key: 'pdf', label: 'PDF', url: '/lines/a/pdf'})], [], []]

        const compact = mount(TableBuilder, {props: {table}})
        const normal = mount(TableBuilder, {props: {table: {...table, density: 'normal'} as TableData}})

        expect(classesOf(compact, '[data-row-action="edit"]')).toEqual(expect.arrayContaining(['size-7', 'pointer-coarse:size-10']))
        expect(classesOf(compact, '[data-row-action="edit"]')).not.toContain('size-8')
        expect(classesOf(compact, '[data-row-action="pdf"]')).toEqual(expect.arrayContaining(['h-7', 'pointer-coarse:h-10']))
        expect(classesOf(normal, '[data-row-action="edit"]')).toContain('size-8')
        expect(classesOf(normal, '[data-row-action="edit"]')).not.toContain('size-7')
    })

    it('lets the cell and head classes of the table win over the compact density', () => {
        const table = {...tableData(), density: 'compact', cellClass: 'py-3', headClass: 'h-14'} as TableData
        const wrapper = mount(TableBuilder, {props: {table}})

        const cell = classesOf(wrapper, 'tbody td')
        const head = classesOf(wrapper, 'thead th')

        expect(cell).toEqual(expect.arrayContaining(['px-3', 'py-3']))
        expect(cell).not.toContain('py-1.5')
        expect(head).toEqual(expect.arrayContaining(['h-14', 'px-3']))
        expect(head).not.toContain('h-9')
    })
})

describe('TableBuilder reorder persistence', () => {
    beforeEach(() => {
        vi.mocked(router.post).mockClear()
    })

    function persistedTable(): TableData {
        return {...tableData(), reorder: {column: 'sort_order', key: 'id', url: '/table/reorder?signature=x'}}
    }

    it('shows handles and posts the moved row and its target', async () => {
        const wrapper = mount(TableBuilder, {props: {table: persistedTable()}})

        await wrapper.findAll('[data-reorder-handle]')[0].trigger('dragstart', {dataTransfer: dataTransfer()})
        await wrapper.findAll('tbody tr')[2].trigger('drop')

        expect(wrapper.emitted('reorder')).toHaveLength(1)
        expect(router.post).toHaveBeenCalledWith('/table/reorder?signature=x', {id: 'a', to: 'c'}, expect.objectContaining({preserveScroll: true}))
    })

    it('hides the handles while sorted on another column', () => {
        const table = persistedTable()
        table.columns = [{...column('name'), sortable: true, sorted: 'asc'}]

        const wrapper = mount(TableBuilder, {props: {table}})

        expect(wrapper.findAll('[data-reorder-handle]')).toHaveLength(0)
    })

    it('does not post without a reorder url', async () => {
        const wrapper = mount(TableBuilder, {props: {table: tableData(), reorderable: true}})

        await wrapper.findAll('[data-reorder-handle]')[0].trigger('dragstart', {dataTransfer: dataTransfer()})
        await wrapper.findAll('tbody tr')[2].trigger('drop')

        expect(router.post).not.toHaveBeenCalled()
    })
})

describe('TableBuilder history', () => {
    beforeEach(() => {
        vi.mocked(router.get).mockClear()
        window.history.replaceState({}, '', '/lines')
    })

    function sortableTable(): TableData {
        const table = tableData()
        table.columns = [{...column('name'), sortable: true}]

        return table
    }

    it('replaces the history entry on a sort by default', async () => {
        const wrapper = mount(TableBuilder, {props: {table: sortableTable()}})

        await wrapper.find('thead button').trigger('click')

        expect(vi.mocked(router.get).mock.calls[0][2]).toMatchObject({replace: true})
    })

    it('pushes a history entry on a sort with history push', async () => {
        const wrapper = mount(TableBuilder, {props: {table: sortableTable(), history: 'push'}})

        await wrapper.find('thead button').trigger('click')

        expect(vi.mocked(router.get).mock.calls[0][2]).toMatchObject({replace: false})
    })
})

describe('TableBuilder date filters', () => {
    beforeEach(() => {
        vi.mocked(router.get).mockClear()
        window.history.replaceState({}, '', '/lines')
    })

    function visitedQuery(): URLSearchParams {
        const url = vi.mocked(router.get).mock.calls.at(-1)![0] as string

        return new URLSearchParams(url.split('?')[1])
    }

    it('applies a date range as one from..to value', async () => {
        const table = tableData()
        table.filters = [{key: 'period', label: 'Period', options: {}, value: '2026-10-01..', type: 'date_range'}]

        const wrapper = mount(TableBuilder, {props: {table}, attachTo: document.body})

        await wrapper.find('button').trigger('click')
        await flush()

        const to = document.querySelector<HTMLInputElement>('[data-filter-key="period.to"]')!
        to.value = '2026-10-31'
        to.dispatchEvent(new Event('change'))

        expect(visitedQuery().get('lines_filter[period]')).toBe('2026-10-01..2026-10-31')

        wrapper.unmount()
    })

    function presetTable(value: string | null): TableData {
        const table = tableData()
        table.filters = [{
            key: 'period',
            label: 'Period',
            options: {},
            value,
            type: 'date_range',
            presets: [{key: 'upcoming', label: 'Upcoming'}, {key: 'past', label: 'Past'}],
        }]

        return table
    }

    async function openFilters(table: TableData) {
        const wrapper = mount(TableBuilder, {props: {table}, attachTo: document.body})

        await wrapper.find('button').trigger('click')
        await flush()

        return wrapper
    }

    it('offers the presets and hides the date inputs while a preset is active', async () => {
        const wrapper = await openFilters(presetTable('upcoming'))

        const select = document.querySelector<HTMLSelectElement>('[data-filter-preset="period"]')!

        expect(Array.from(select.options).map((option) => option.textContent?.trim())).toEqual(['any', 'Upcoming', 'Past', 'custom'])
        expect(select.value).toBe('upcoming')
        expect(document.querySelector('[data-filter-key="period.from"]')).toBeNull()

        select.value = 'past'
        select.dispatchEvent(new Event('change'))

        expect(visitedQuery().get('lines_filter[period]')).toBe('past')

        wrapper.unmount()
    })

    async function selectFilterLabels(filter: Record<string, unknown>): Promise<string[]> {
        const table = tableData()
        table.filters = [{key: 'company', label: 'Company', value: null, type: 'select', ...filter}] as TableData['filters']

        const wrapper = await openFilters(table)
        const select = document.querySelector<HTMLSelectElement>('[data-testid="table-filter-company"]')!
        const labels = Array.from(select.options).map((option) => option.textContent?.trim() as string)

        wrapper.unmount()

        return labels
    }

    it('renders select options in the order of the ordered option list', async () => {
        const labels = await selectFilterLabels({
            options: {1: 'Company A', 2: 'Company B', '': 'All'},
            optionList: [
                {value: '', label: 'All'},
                {value: '2', label: 'Company B'},
                {value: '1', label: 'Company A'},
            ],
        })

        expect(labels).toEqual(['All', 'Company B', 'Company A'])
    })

    it('falls back to the options object when the server sends no ordered list', async () => {
        const labels = await selectFilterLabels({options: {open: 'Open', closed: 'Closed'}})

        expect(labels).toEqual(['Open', 'Closed'])
    })

    it('clears a preset with an empty range so a default preset does not come back', async () => {
        const wrapper = await openFilters(presetTable('upcoming'))

        const select = document.querySelector<HTMLSelectElement>('[data-filter-preset="period"]')!
        select.value = '..'
        select.dispatchEvent(new Event('change'))

        expect(visitedQuery().get('lines_filter[period]')).toBe('..')

        wrapper.unmount()
    })

    it('shows the date inputs for a custom range', async () => {
        const wrapper = await openFilters(presetTable('2026-10-01..2026-10-31'))

        expect(document.querySelector<HTMLSelectElement>('[data-filter-preset="period"]')!.value).toBe('custom')
        expect(document.querySelector<HTMLInputElement>('[data-filter-key="period.from"]')!.value).toBe('2026-10-01')

        wrapper.unmount()
    })

    function statusTable(value: string | null): TableData {
        const table = tableData()
        table.filters = [{
            key: 'status',
            label: 'Status',
            options: {'': 'All', open: 'Open', in_progress: 'In progress', closed: 'Closed'},
            optionList: [
                {value: '', label: 'All'},
                {value: 'open', label: 'Open'},
                {value: 'in_progress', label: 'In progress'},
                {value: 'closed', label: 'Closed'},
            ],
            value,
            type: 'select',
            multiple: true,
        }]

        return table
    }

    async function openStatusOptions(table: TableData) {
        const wrapper = await openFilters(table)

        document.querySelector<HTMLElement>('[data-filter-multiple="status"]')!.click()
        await flush()

        return wrapper
    }

    function statusOption(value: string): HTMLElement {
        return document.querySelector<HTMLElement>(`[data-filter-options="status"] [data-filter-option="${value}"]`)!
    }

    it('offers a checkbox per option of a multiple select filter, without the empty option', async () => {
        const wrapper = await openStatusOptions(statusTable('open,closed'))

        const options = Array.from(document.querySelectorAll<HTMLElement>('[data-filter-options="status"] [role="option"]'))

        expect(document.querySelector('select[data-testid="table-filter-status"]')).toBeNull()
        expect(options.map((option) => option.querySelector('[data-filter-option-label]')?.textContent?.trim())).toEqual(['Open', 'In progress', 'Closed'])
        expect(options.map((option) => option.getAttribute('aria-selected'))).toEqual(['true', 'false', 'true'])

        wrapper.unmount()
    })

    it('summarises the selected labels in the trigger', async () => {
        const summary = async (value: string | null): Promise<string> => {
            const wrapper = await openFilters(statusTable(value))
            const text = document.querySelector('[data-filter-multiple="status"]')!.textContent!.trim()

            wrapper.unmount()

            return text
        }

        expect(await summary(null)).toBe('All')
        expect(await summary('closed')).toBe('Closed')
        expect(await summary('closed,open,in_progress')).toBe('Open, In progress, Closed')
    })

    it('applies the selection comma separated in option order and keeps the menu open', async () => {
        const wrapper = await openStatusOptions(statusTable('closed'))

        statusOption('open').click()
        await flush()

        expect(visitedQuery().get('lines_filter[status]')).toBe('open,closed')
        expect(statusOption('open').getAttribute('aria-selected')).toBe('true')
        expect(document.querySelector('[data-filter-options="status"]')).not.toBeNull()

        statusOption('in_progress').click()
        await flush()

        expect(visitedQuery().get('lines_filter[status]')).toBe('open,in_progress,closed')

        wrapper.unmount()
    })

    it('removes the filter from the query when every option is unchecked', async () => {
        const wrapper = await openStatusOptions(statusTable('open'))

        statusOption('open').click()
        await flush()

        expect(visitedQuery().has('lines_filter[status]')).toBe(false)

        wrapper.unmount()
    })

    it('sends the selection as one comma separated filter over http', async () => {
        const fetcher = vi.fn().mockResolvedValue({data: []})
        const wrapper = mount(TableBuilder, {
            props: {table: statusTable('open'), transport: 'http', source: '/lines', fetcher},
            attachTo: document.body,
        })
        await flush()

        await wrapper.find('[data-filter-toggle]').trigger('click')
        await flush()
        document.querySelector<HTMLElement>('[data-filter-multiple="status"]')!.click()
        await flush()

        statusOption('closed').click()
        await flush()

        expect(fetcher.mock.calls.at(-1)![0].filters).toEqual({status: 'open,closed'})

        wrapper.unmount()
    })

    function finishVisit(call: number): void {
        const options = vi.mocked(router.get).mock.calls[call][2] as {onFinish?: () => void}

        options.onFinish?.()
    }

    it('starts a click from the latest selection while earlier visits are still answering', async () => {
        const wrapper = await openStatusOptions(statusTable('closed'))

        statusOption('open').click()
        await flush()
        statusOption('in_progress').click()
        await flush()

        await wrapper.setProps({table: statusTable('open,closed')})
        finishVisit(0)
        await flush()

        expect(statusOption('in_progress').getAttribute('aria-selected')).toBe('true')

        statusOption('closed').click()
        await flush()

        expect(visitedQuery().get('lines_filter[status]')).toBe('open,in_progress')

        wrapper.unmount()
    })

    it('falls back to the server value when a visit finishes without changing the filters', async () => {
        const wrapper = await openStatusOptions(statusTable('closed'))

        statusOption('open').click()
        await flush()

        expect(statusOption('open').getAttribute('aria-selected')).toBe('true')

        finishVisit(0)
        await flush()

        expect(statusOption('open').getAttribute('aria-selected')).toBe('false')

        wrapper.unmount()
    })

    it('drops values that are not among the options and resets the page', async () => {
        window.history.replaceState({}, '', '/lines?lines_page=3')

        const wrapper = await openStatusOptions(statusTable('open,unknown'))

        statusOption('closed').click()
        await flush()

        expect(visitedQuery().get('lines_filter[status]')).toBe('open,closed')
        expect(visitedQuery().has('lines_page')).toBe(false)

        wrapper.unmount()
    })

    it('compares numeric option values as strings', async () => {
        const table = statusTable('0')
        table.filters[0].optionList = [{value: 0, label: 'Low'}, {value: 1, label: 'High'}] as unknown as typeof table.filters[0]['optionList']
        table.filters[0].options = {0: 'Low', 1: 'High'}

        const wrapper = await openStatusOptions(table)

        expect(statusOption('0').getAttribute('aria-selected')).toBe('true')

        statusOption('1').click()
        await flush()

        expect(visitedQuery().get('lines_filter[status]')).toBe('0,1')

        wrapper.unmount()
    })

    function statusTrigger(): HTMLElement {
        return document.querySelector<HTMLElement>('[data-filter-multiple="status"]')!
    }

    function keydown(element: Element, key: string): void {
        element.dispatchEvent(new KeyboardEvent('keydown', {key, bubbles: true, cancelable: true}))
    }

    it('renders the field like a select, with the list below it closed until clicked', async () => {
        const wrapper = await openFilters(statusTable('open'))

        expect(statusTrigger().tagName).toBe('BUTTON')
        expect(statusTrigger().getAttribute('aria-haspopup')).toBe('listbox')
        expect(statusTrigger().getAttribute('aria-expanded')).toBe('false')
        expect(document.querySelector('[data-filter-options="status"]')).toBeNull()

        statusTrigger().click()
        await flush()

        const listbox = document.querySelector<HTMLElement>('[data-filter-options="status"]')!

        expect(statusTrigger().getAttribute('aria-expanded')).toBe('true')
        expect(listbox.getAttribute('role')).toBe('listbox')
        expect(listbox.getAttribute('aria-multiselectable')).toBe('true')
        expect(statusTrigger().parentElement!.contains(listbox)).toBe(true)
        expect(document.activeElement).toBe(listbox)

        wrapper.unmount()
    })

    it.each(['Enter', ' ', 'ArrowDown'])('opens the options with the %s key', async (key) => {
        const wrapper = await openFilters(statusTable(null))

        statusTrigger().focus()
        keydown(statusTrigger(), key)
        await flush()

        expect(document.querySelector('[data-filter-options="status"]')).not.toBeNull()
        expect(statusTrigger().getAttribute('aria-label')).toBe('Status: All')

        wrapper.unmount()
    })

    it('moves with the arrow keys, toggles with Space and closes with Escape', async () => {
        const wrapper = await openStatusOptions(statusTable(null))
        const listbox = document.querySelector<HTMLElement>('[data-filter-options="status"]')!

        keydown(listbox, 'ArrowDown')
        await flush()

        expect(listbox.getAttribute('aria-activedescendant')).toBe(statusOption('in_progress').id)

        keydown(listbox, ' ')
        await flush()

        expect(visitedQuery().get('lines_filter[status]')).toBe('in_progress')

        keydown(listbox, 'ArrowUp')
        keydown(listbox, ' ')
        await flush()

        expect(visitedQuery().get('lines_filter[status]')).toBe('open,in_progress')

        keydown(listbox, 'Escape')
        await flush()

        expect(document.querySelector('[data-filter-options="status"]')).toBeNull()
        expect(document.activeElement).toBe(statusTrigger())
        expect(document.querySelector('[data-filter-toggle]')!.getAttribute('aria-expanded')).toBe('true')

        wrapper.unmount()
    })

    it('keeps letters inside the field and the list but lets shortcuts through', async () => {
        const wrapper = await openStatusOptions(statusTable(null))
        const listbox = document.querySelector<HTMLElement>('[data-filter-options="status"]')!
        const reached: string[] = []
        const listener = (event: KeyboardEvent) => reached.push(`${event.ctrlKey ? 'Ctrl+' : ''}${event.key}`)

        window.addEventListener('keydown', listener)

        keydown(listbox, 'c')
        keydown(statusTrigger(), 'c')
        listbox.dispatchEvent(new KeyboardEvent('keydown', {key: 'k', ctrlKey: true, bubbles: true, cancelable: true}))
        statusTrigger().dispatchEvent(new KeyboardEvent('keydown', {key: 'k', ctrlKey: true, bubbles: true, cancelable: true}))
        await flush()

        window.removeEventListener('keydown', listener)

        expect(reached).toEqual(['Ctrl+k', 'Ctrl+k'])
        expect(document.querySelector('[data-filter-options="status"]')).not.toBeNull()

        wrapper.unmount()
    })

    it('closes only the list with Escape while it is open, and the panel with Escape on the closed field', async () => {
        const wrapper = await openStatusOptions(statusTable(null))
        const panelToggle = document.querySelector('[data-filter-toggle]')!

        keydown(document.querySelector('[data-filter-options="status"]')!, 'Escape')
        await flush()

        expect(document.querySelector('[data-filter-options="status"]')).toBeNull()
        expect(panelToggle.getAttribute('aria-expanded')).toBe('true')

        keydown(statusTrigger(), 'Escape')
        await flush()

        expect(panelToggle.getAttribute('aria-expanded')).toBe('false')

        wrapper.unmount()
    })

    it('jumps to the first and last option with Home and End', async () => {
        const wrapper = await openStatusOptions(statusTable(null))
        const listbox = document.querySelector<HTMLElement>('[data-filter-options="status"]')!

        keydown(listbox, 'End')
        await flush()

        expect(listbox.getAttribute('aria-activedescendant')).toBe(statusOption('closed').id)

        keydown(listbox, 'Home')
        await flush()

        expect(listbox.getAttribute('aria-activedescendant')).toBe(statusOption('open').id)

        wrapper.unmount()
    })

    it('closes the list on Tab without stopping the focus from moving on', async () => {
        const wrapper = await openStatusOptions(statusTable(null))
        const listbox = document.querySelector<HTMLElement>('[data-filter-options="status"]')!

        const notCancelled = listbox.dispatchEvent(new KeyboardEvent('keydown', {key: 'Tab', bubbles: true, cancelable: true}))
        await flush()

        expect(notCancelled).toBe(true)
        expect(document.querySelector('[data-filter-options="status"]')).toBeNull()

        wrapper.unmount()
    })

    it('closes the list when the focus moves outside the field', async () => {
        const table = statusTable(null)
        table.filters.push({key: 'name', label: 'Name', options: {}, value: null, type: 'text'})

        const wrapper = await openStatusOptions(table)

        document.querySelector<HTMLElement>('[data-testid="table-filter-name"]')!.focus()
        await flush()

        expect(document.querySelector('[data-filter-options="status"]')).toBeNull()

        wrapper.unmount()
    })

    it('closes the list on a click on the field while it is open, and only controls the list while open', async () => {
        const wrapper = await openFilters(statusTable(null))

        expect(statusTrigger().hasAttribute('aria-controls')).toBe(false)

        statusTrigger().click()
        await flush()

        const listbox = document.querySelector<HTMLElement>('[data-filter-options="status"]')!

        expect(statusTrigger().getAttribute('aria-controls')).toBe(listbox.id)
        expect(statusTrigger().dispatchEvent(new MouseEvent('mousedown', {bubbles: true, cancelable: true}))).toBe(false)
        expect(document.activeElement).toBe(listbox)

        statusTrigger().click()
        await flush()

        expect(document.querySelector('[data-filter-options="status"]')).toBeNull()
        expect(document.activeElement).toBe(statusTrigger())

        wrapper.unmount()
    })

    it('selects just one option with its only action, keeping the list open', async () => {
        const wrapper = await openStatusOptions(statusTable('open,closed'))

        statusOption('in_progress').querySelector<HTMLElement>('[data-filter-only]')!.click()
        await flush()

        expect(visitedQuery().get('lines_filter[status]')).toBe('in_progress')
        expect(statusOption('in_progress').getAttribute('aria-selected')).toBe('true')
        expect(statusOption('open').getAttribute('aria-selected')).toBe('false')
        expect(document.querySelector('[data-filter-options="status"]')).not.toBeNull()

        wrapper.unmount()
    })

    it('clears every value with clear all, which is disabled without a selection', async () => {
        const wrapper = await openStatusOptions(statusTable('open,closed'))
        const clear = () => document.querySelector<HTMLButtonElement>('[data-filter-clear="status"]')!

        clear().click()
        await flush()

        expect(visitedQuery().has('lines_filter[status]')).toBe(false)
        expect(clear().disabled).toBe(true)

        wrapper.unmount()
    })

    it('selects only the active option with o and clears every value with Delete or Backspace', async () => {
        const wrapper = await openStatusOptions(statusTable('open,closed'))
        const listbox = document.querySelector<HTMLElement>('[data-filter-options="status"]')!

        keydown(listbox, 'ArrowDown')
        keydown(listbox, 'o')
        await flush()

        expect(visitedQuery().get('lines_filter[status]')).toBe('in_progress')

        keydown(listbox, 'Delete')
        await flush()

        expect(visitedQuery().has('lines_filter[status]')).toBe(false)

        await wrapper.setProps({table: statusTable('open')})
        keydown(listbox, 'Backspace')
        await flush()

        expect(vi.mocked(router.get)).toHaveBeenCalledTimes(3)
        expect(visitedQuery().has('lines_filter[status]')).toBe(false)
        expect(document.querySelector('[data-filter-options="status"]')).not.toBeNull()

        wrapper.unmount()
    })

    function presetStatusTable(value: string | null): TableData {
        const table = statusTable(value)
        table.filters[0].presets = [
            {label: 'Active', values: ['in_progress', 'open']},
            {label: 'Done', values: ['closed']},
        ]

        return table
    }

    function presetPills(): HTMLElement[] {
        return Array.from(document.querySelectorAll<HTMLElement>('[data-filter-segments="presets"] [data-filter-segment]'))
    }

    it('renders the presets as a segmented group in the toolbar, before the filter button', async () => {
        const wrapper = mount(TableBuilder, {props: {table: presetStatusTable(null)}, attachTo: document.body})
        await flush()

        const group = document.querySelector<HTMLElement>('[data-filter-segments="presets"]')!

        expect(group.getAttribute('role')).toBe('group')
        expect(group.closest('[data-search-placement]')).not.toBeNull()
        expect(group.compareDocumentPosition(document.querySelector('[data-filter-toggle]')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
        expect(document.querySelector('[data-filter-only-select]')).toBeNull()

        wrapper.unmount()
    })

    it('highlights the preset whose values equal the selection in any order', async () => {
        const wrapper = mount(TableBuilder, {props: {table: presetStatusTable('open,in_progress')}, attachTo: document.body})
        await flush()

        expect(presetPills().map((pill) => pill.textContent?.trim())).toEqual(['Active', 'Done'])
        expect(presetPills().map((pill) => pill.getAttribute('aria-pressed'))).toEqual(['true', 'false'])

        await wrapper.setProps({table: presetStatusTable('open,in_progress,closed')})

        expect(presetPills().map((pill) => pill.getAttribute('aria-pressed'))).toEqual(['false', 'false'])

        wrapper.unmount()
    })

    it('sets the filter to exactly the values of a clicked preset and resets the page', async () => {
        window.history.replaceState({}, '', '/lines?lines_page=3&lines_filter[status]=open')

        const wrapper = mount(TableBuilder, {props: {table: presetStatusTable('open')}, attachTo: document.body})
        await flush()

        presetPills()[0].click()
        await flush()

        expect(visitedQuery().get('lines_filter[status]')).toBe('open,in_progress')
        expect(visitedQuery().has('lines_page')).toBe(false)
        expect(vi.mocked(router.get).mock.calls.at(-1)![2]).toMatchObject({replace: true})
        expect(presetPills()[0].getAttribute('aria-pressed')).toBe('true')

        wrapper.unmount()
    })

    it('applies a preset over http', async () => {
        const fetcher = vi.fn().mockResolvedValue({data: []})
        const wrapper = mount(TableBuilder, {
            props: {table: presetStatusTable(null), transport: 'http', source: '/lines', fetcher},
            attachTo: document.body,
        })
        await flush()

        presetPills()[1].click()
        await flush()

        expect(fetcher.mock.calls.at(-1)![0].filters).toEqual({status: 'closed'})

        wrapper.unmount()
    })

    it('describes each preset with the labels of its options in preset order', async () => {
        const wrapper = mount(TableBuilder, {props: {table: presetStatusTable(null)}, attachTo: document.body})
        await flush()

        expect(presetPills().map((pill) => pill.getAttribute('title'))).toEqual(['In progress, Open', 'Closed'])

        presetPills().forEach((pill) => {
            const description = document.getElementById(pill.getAttribute('aria-describedby')!)!

            expect(description.hasAttribute('data-filter-segment-description')).toBe(true)
            expect(description.classList.contains('sr-only')).toBe(true)
            expect(description.textContent?.trim()).toBe(pill.getAttribute('title'))
        })

        wrapper.unmount()
    })

    it('clears the filter when the active preset is clicked and resets the page', async () => {
        window.history.replaceState({}, '', '/lines?lines_page=3&lines_filter[status]=open,in_progress')

        const wrapper = mount(TableBuilder, {props: {table: presetStatusTable('open,in_progress')}, attachTo: document.body})
        await flush()

        presetPills()[0].click()
        await flush()

        expect(visitedQuery().has('lines_filter[status]')).toBe(false)
        expect(visitedQuery().has('lines_page')).toBe(false)
        expect(vi.mocked(router.get).mock.calls.at(-1)![2]).toMatchObject({replace: true})
        expect(presetPills().map((pill) => pill.getAttribute('aria-pressed'))).toEqual(['false', 'false'])

        wrapper.unmount()
    })

    it('clears the filter over http when the active preset is clicked', async () => {
        const fetcher = vi.fn().mockResolvedValue({data: []})
        const wrapper = mount(TableBuilder, {
            props: {table: presetStatusTable('closed'), transport: 'http', source: '/lines', fetcher},
            attachTo: document.body,
        })
        await flush()

        presetPills()[1].click()
        await flush()

        expect(fetcher.mock.calls.at(-1)![0].filters).not.toHaveProperty('status')
        expect(presetPills()[1].getAttribute('aria-pressed')).toBe('false')

        wrapper.unmount()
    })

    it('prefixes the presets with the filter label when several filters have presets', async () => {
        const table = presetStatusTable(null)
        table.filters.push({
            ...table.filters[0],
            key: 'priority',
            label: 'Priority',
            presets: [{label: 'Active', values: ['open']}],
        })

        const wrapper = mount(TableBuilder, {props: {table}, attachTo: document.body})
        await flush()

        expect(presetPills().map((pill) => pill.textContent?.trim())).toEqual(['Status: Active', 'Status: Done', 'Priority: Active'])

        wrapper.unmount()
    })

    it('keeps a select filter without multiple as a native select', async () => {
        const table = tableData()
        table.filters = [{key: 'company', label: 'Company', options: {'': 'All', 1: 'Company A', 2: 'Company B'}, value: '1', type: 'select'}]

        const wrapper = await openFilters(table)
        const select = document.querySelector<HTMLSelectElement>('select[data-testid="table-filter-company"]')!

        expect(document.querySelector('[data-filter-multiple]')).toBeNull()
        expect(select.value).toBe('1')

        select.value = '2'
        select.dispatchEvent(new Event('change'))

        expect(visitedQuery().get('lines_filter[company]')).toBe('2')

        wrapper.unmount()
    })
})

describe('TableBuilder pinned filters', () => {
    beforeEach(() => {
        vi.mocked(router.get).mockClear()
        window.history.replaceState({}, '', '/lines')
    })

    function visitedQuery(): URLSearchParams {
        const url = vi.mocked(router.get).mock.calls.at(-1)![0] as string

        return new URLSearchParams(url.split('?')[1])
    }

    function pinnedTable(pinAll: boolean): TableData {
        const table = tableData()
        table.filters = [
            {
                key: 'company',
                label: 'Company',
                options: {'': 'All', 1: 'Company A', 2: 'Company B'},
                value: null,
                type: 'select',
                pinned: true,
            },
            {
                key: 'status',
                label: 'Status',
                options: {open: 'Open', closed: 'Closed'},
                optionList: [{value: 'open', label: 'Open'}, {value: 'closed', label: 'Closed'}],
                value: 'open',
                type: 'select',
                multiple: true,
                pinned: pinAll,
            },
        ]

        return table
    }

    it('renders a pinned filter in the toolbar and leaves it out of the filter dropdown', async () => {
        const wrapper = mount(TableBuilder, {props: {table: pinnedTable(false)}, attachTo: document.body})
        await flush()

        expect(document.querySelector('[data-pinned-filter="company"] select[data-testid="table-filter-company"]')).not.toBeNull()

        await wrapper.find('[data-filter-toggle]').trigger('click')
        await flush()

        expect(document.querySelectorAll('select[data-testid="table-filter-company"]')).toHaveLength(1)
        expect(document.querySelector('[data-pinned-filter="status"]')).toBeNull()
        expect(document.querySelector('[role="menu"] [data-filter-multiple="status"]')).not.toBeNull()

        wrapper.unmount()
    })

    it('hides the filter dropdown when every filter is pinned', async () => {
        const wrapper = mount(TableBuilder, {props: {table: pinnedTable(true)}, attachTo: document.body})
        await flush()

        expect(document.querySelector('[data-filter-toggle]')).toBeNull()
        expect(document.querySelector('[data-pinned-filter="status"] [data-filter-multiple="status"]')!.textContent!.trim()).toBe('Open')

        wrapper.unmount()
    })

    it('applies a pinned filter through the same query string', async () => {
        const wrapper = mount(TableBuilder, {props: {table: pinnedTable(true)}, attachTo: document.body})
        await flush()

        const select = document.querySelector<HTMLSelectElement>('[data-pinned-filter="company"] select')!
        select.value = '2'
        select.dispatchEvent(new Event('change'))

        expect(visitedQuery().get('lines_filter[company]')).toBe('2')

        document.querySelector<HTMLElement>('[data-pinned-filter="status"] [data-filter-multiple="status"]')!.click()
        await flush()
        document.querySelector<HTMLElement>('[data-filter-options="status"] [data-filter-option="closed"]')!.click()
        await flush()

        expect(visitedQuery().get('lines_filter[status]')).toBe('open,closed')

        wrapper.unmount()
    })
    it('renders the inputs of a pinned date range filter in the toolbar, not in the dropdown', async () => {
        const table = pinnedTable(false)
        table.filters.push({
            key: 'period',
            label: 'Period',
            options: {},
            value: '2026-10-01..2026-10-31',
            type: 'date_range',
            pinned: true,
        })

        const wrapper = mount(TableBuilder, {props: {table}, attachTo: document.body})
        await flush()

        expect(document.querySelector<HTMLInputElement>('[data-pinned-filter="period"] [data-filter-key="period.from"]')!.value).toBe('2026-10-01')
        expect(document.querySelector<HTMLInputElement>('[data-pinned-filter="period"] [data-filter-key="period.to"]')!.value).toBe('2026-10-31')

        await wrapper.find('[data-filter-toggle]').trigger('click')
        await flush()

        expect(document.querySelectorAll('[data-filter-key="period.from"]')).toHaveLength(1)

        wrapper.unmount()
    })

    it('closes the floating list of a pinned multiple select filter when the focus moves outside it', async () => {
        const wrapper = mount(TableBuilder, {props: {table: pinnedTable(true)}, attachTo: document.body})
        await flush()

        document.querySelector<HTMLElement>('[data-pinned-filter="status"] [data-filter-multiple="status"]')!.click()
        await flush()

        expect(document.querySelector('[data-filter-options="status"]')).not.toBeNull()

        document.querySelector<HTMLElement>('[data-pinned-filter="company"] select')!.focus()
        await flush()

        expect(document.querySelector('[data-filter-options="status"]')).toBeNull()

        wrapper.unmount()
    })
})

describe('TableBuilder toggle filters', () => {
    beforeEach(() => {
        vi.mocked(router.get).mockClear()
        window.history.replaceState({}, '', '/lines')
    })

    function visitedQuery(): URLSearchParams {
        const url = vi.mocked(router.get).mock.calls.at(-1)![0] as string

        return new URLSearchParams(url.split('?')[1])
    }

    function toggleTable(scope: string, period: string = 'month'): TableData {
        const table = tableData()
        table.filters = [
            {
                key: 'company',
                label: 'Company',
                options: {'': 'All', 1: 'Company A'},
                value: null,
                type: 'select',
            },
            {
                key: 'scope',
                label: 'Scope',
                options: {mine: 'Mine', all: 'Everyone'},
                value: scope,
                type: 'select',
                toggle: true,
            },
            {
                key: 'period',
                label: 'Period',
                options: {week: 'Week', month: 'Month'},
                value: period,
                type: 'select',
                toggle: true,
            },
        ]

        return table
    }

    function segments(key: string): HTMLButtonElement[] {
        return Array.from(document.querySelectorAll<HTMLButtonElement>(`[data-filter-segments="${key}"] [data-filter-segment]`))
    }

    it('renders one segmented group per toggle filter, in order, before the filter button', async () => {
        const wrapper = mount(TableBuilder, {props: {table: toggleTable('mine')}, attachTo: document.body})
        await flush()

        const groups = Array.from(document.querySelectorAll<HTMLElement>('[data-filter-segments]'))

        expect(groups.map((group) => group.getAttribute('data-filter-segments'))).toEqual(['scope', 'period'])
        expect(groups.map((group) => group.getAttribute('aria-label'))).toEqual(['Scope', 'Period'])
        expect(groups.every((group) => group.getAttribute('role') === 'group')).toBe(true)
        expect(groups[1].compareDocumentPosition(document.querySelector('[data-filter-toggle]')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
        expect(segments('scope').map((segment) => segment.textContent?.trim())).toEqual(['Mine', 'Everyone'])
        expect(segments('scope').map((segment) => segment.getAttribute('aria-pressed'))).toEqual(['true', 'false'])
        expect(segments('period').map((segment) => segment.getAttribute('aria-pressed'))).toEqual(['false', 'true'])

        wrapper.unmount()
    })

    it('leaves toggle filters out of the filter dropdown and hides the button when only toggles remain', async () => {
        const wrapper = mount(TableBuilder, {props: {table: toggleTable('mine')}, attachTo: document.body})
        await flush()

        await wrapper.find('[data-filter-toggle]').trigger('click')
        await flush()

        expect(document.querySelector('[role="menu"] [data-testid="table-filter-company"]')).not.toBeNull()
        expect(document.querySelector('[role="menu"] [data-testid="table-filter-scope"]')).toBeNull()

        wrapper.unmount()

        const table = toggleTable('mine')
        table.filters = table.filters.filter((filter) => filter.toggle)

        const onlyToggles = mount(TableBuilder, {props: {table}, attachTo: document.body})
        await flush()

        expect(document.querySelector('[data-filter-toggle]')).toBeNull()
        expect(segments('scope')).toHaveLength(2)

        onlyToggles.unmount()
    })

    it('applies a clicked segment through the query string and resets the page', async () => {
        window.history.replaceState({}, '', '/lines?lines_page=3')

        const wrapper = mount(TableBuilder, {props: {table: toggleTable('mine')}, attachTo: document.body})
        await flush()

        segments('scope')[1].click()
        await flush()

        expect(visitedQuery().get('lines_filter[scope]')).toBe('all')
        expect(visitedQuery().has('lines_page')).toBe(false)
        expect(vi.mocked(router.get).mock.calls.at(-1)![2]).toMatchObject({replace: true})

        wrapper.unmount()
    })

    it('drops the filter from the query string when the default segment is chosen', async () => {
        window.history.replaceState({}, '', '/lines?lines_filter%5Bscope%5D=all&lines_page=3')

        const table = toggleTable('all')
        table.filters[1].defaultValue = 'mine'

        const wrapper = mount(TableBuilder, {props: {table}, attachTo: document.body})
        await flush()

        segments('scope')[0].click()
        await flush()

        expect(visitedQuery().has('lines_filter[scope]')).toBe(false)
        expect(visitedQuery().has('lines_page')).toBe(false)
        expect(vi.mocked(router.get).mock.calls.at(-1)![2]).toMatchObject({replace: true})

        wrapper.unmount()
    })

    it('still sets a non default segment in the query string when a default value is known', async () => {
        const table = toggleTable('mine')
        table.filters[1].defaultValue = 'mine'

        const wrapper = mount(TableBuilder, {props: {table}, attachTo: document.body})
        await flush()

        segments('scope')[1].click()
        await flush()

        expect(visitedQuery().get('lines_filter[scope]')).toBe('all')

        wrapper.unmount()
    })

    it('sends the default segment as absent over http and keeps it highlighted', async () => {
        const fetcher = vi.fn().mockResolvedValue({data: []})
        const table = toggleTable('all')
        table.filters[1].defaultValue = 'mine'

        const wrapper = mount(TableBuilder, {
            props: {table, transport: 'http', source: '/lines', fetcher},
            attachTo: document.body,
        })
        await flush()

        segments('scope')[0].click()
        await flush()

        expect(fetcher.mock.calls.at(-1)![0].filters).not.toHaveProperty('scope')
        expect(segments('scope').map((segment) => segment.getAttribute('aria-pressed'))).toEqual(['true', 'false'])

        wrapper.unmount()
    })

    it('does nothing on a click on the active segment', async () => {
        const wrapper = mount(TableBuilder, {props: {table: toggleTable('mine')}, attachTo: document.body})
        await flush()

        segments('scope')[0].click()
        await flush()

        expect(vi.mocked(router.get)).not.toHaveBeenCalled()
        expect(segments('scope')[0].hasAttribute('title')).toBe(false)
        expect(segments('scope')[0].hasAttribute('aria-describedby')).toBe(false)

        wrapper.unmount()
    })

    it('applies a toggle over http', async () => {
        const fetcher = vi.fn().mockResolvedValue({data: []})
        const wrapper = mount(TableBuilder, {
            props: {table: toggleTable('mine'), transport: 'http', source: '/lines', fetcher},
            attachTo: document.body,
        })
        await flush()

        segments('period')[0].click()
        await flush()

        expect(fetcher.mock.calls.at(-1)![0].filters).toMatchObject({period: 'week'})

        wrapper.unmount()
    })
})

describe('TableBuilder totals', () => {
    function tableWithTotals(): TableData {
        const table = tableData()
        table.columns = [column('name'), column('hours'), column('amount')]
        table.totals = {label: 'Total', values: {hours: 12, amount: '&euro; 1.250,00'}}

        return table
    }

    it('renders the totals in a footer under their columns with the label in the first column', () => {
        const wrapper = mount(TableBuilder, {props: {table: tableWithTotals()}})

        const footer = wrapper.find('tfoot[data-totals]')

        expect(footer.find('[data-total-key="name"]').text()).toBe('Total')
        expect(footer.find('[data-total-key="hours"]').text()).toBe('12')
        expect(footer.find('[data-total-key="amount"]').text()).toBe('€ 1.250,00')
    })

    it('lines the footer up with the handle and selection columns', () => {
        const table = tableWithTotals()
        table.bulkActions = [{key: '0', label: 'Delete', url: '/bulk', confirm: false, confirmText: '', confirmButton: '', cancelButton: '', requirePassword: false}]

        const wrapper = mount(TableBuilder, {props: {table, reorderable: true}})

        expect(wrapper.findAll('tfoot td')).toHaveLength(wrapper.findAll('tbody tr')[0].findAll('td').length)
    })

    it('lets a total-{key} slot render a total', () => {
        const wrapper = mount(TableBuilder, {
            props: {table: tableWithTotals()},
            slots: {'total-hours': ({value}: {value: number}) => h('strong', `${value} h`)},
        })

        expect(wrapper.find('[data-total-key="hours"] strong').text()).toBe('12 h')
    })

    it('renders no footer for an empty table or without totals', () => {
        const empty = tableWithTotals()
        empty.data = []

        expect(mount(TableBuilder, {props: {table: empty}}).find('tfoot').exists()).toBe(false)
        expect(mount(TableBuilder, {props: {table: tableData()}}).find('tfoot').exists()).toBe(false)
    })
})

describe('TableBuilder export', () => {
    const signedUrl = 'https://app.test/table/export?expires=1&table=QXBw&signature=abc'

    function exportableTable(): TableData {
        const table = tableData()
        table.queryKeys = {sort: 'lines_sort', filter: 'lines_filter', page: 'lines_page', perPage: 'lines_perPage', columns: 'lines_columns'}
        table.export = {label: 'Export', url: signedUrl}

        return table
    }

    function clickExport(wrapper: ReturnType<typeof mount>): string {
        const link = wrapper.find('a[data-table-export]')

        link.element.addEventListener('click', (event) => event.preventDefault())
        link.element.dispatchEvent(new MouseEvent('click', {bubbles: true, cancelable: true}))

        return link.attributes('href')!
    }

    it('renders an export link only when the table is exportable', () => {
        expect(mount(TableBuilder, {props: {table: tableData()}}).find('[data-table-export]').exists()).toBe(false)

        const link = mount(TableBuilder, {props: {table: exportableTable()}}).find('a[data-table-export]')

        expect(link.text()).toBe('Export')
        expect(link.attributes('download')).toBeDefined()
    })

    it('appends the current sort, search and filters of the page to the signed url', () => {
        window.history.replaceState({}, '', '/lines?lines_sort=-name&lines_filter%5Bstatus%5D=open&signature=page')

        const href = clickExport(mount(TableBuilder, {props: {table: exportableTable()}}))

        expect(href.startsWith(signedUrl + '&')).toBe(true)

        const appended = new URLSearchParams(href.slice(signedUrl.length + 1))

        expect(appended.get('lines_sort')).toBe('-name')
        expect(appended.get('lines_filter[status]')).toBe('open')
        expect(appended.has('signature')).toBe(false)

        window.history.replaceState({}, '', '/')
    })
})

describe('TableBuilder bulk actions', () => {
    const bulkUrl = '/table/bulk-action?signature=x'

    beforeEach(() => {
        vi.mocked(router.post).mockClear()
    })

    function bulkTable(rows = [{id: 'a', name: 'Open'}, {id: 'b', name: 'Second'}]): TableData {
        return {
            ...tableData(),
            data: rows,
            bulkActions: [{key: '0', label: 'Resolve', url: bulkUrl, confirm: false, confirmText: '', confirmButton: '', cancelButton: '', requirePassword: false}],
        } as unknown as TableData
    }

    async function selectFirstRowAndRun(wrapper: ReturnType<typeof mount>) {
        await wrapper.find('tbody [role="checkbox"]').trigger('click')
        await flush()

        const trigger = wrapper.findAll('button').find((button) => button.text() === 'title')!
        await trigger.trigger('click')
        await flush()

        const item = Array.from(document.querySelectorAll<HTMLElement>('[role="menuitem"]')).find((element) => element.textContent?.trim() === 'Resolve')!
        item.click()
        await flush()
    }

    function selectionBar(wrapper: ReturnType<typeof mount>) {
        return wrapper.text().includes('selected_count')
    }

    function postedOptions(): any {
        return vi.mocked(router.post).mock.calls.at(-1)![2]
    }

    it('clears the selection and renders the reloaded rows after an inertia bulk action', async () => {
        const wrapper = mount(TableBuilder, {props: {table: bulkTable()}, attachTo: document.body})

        await selectFirstRowAndRun(wrapper)

        expect(router.post).toHaveBeenCalledWith(bulkUrl, {ids: ['a']}, expect.objectContaining({preserveScroll: true}))
        expect(selectionBar(wrapper)).toBe(true)

        postedOptions().onSuccess()
        await wrapper.setProps({table: bulkTable([{id: 'a', name: 'Resolved'}, {id: 'b', name: 'Second'}])})

        expect(selectionBar(wrapper)).toBe(false)
        expect(wrapper.find('tbody').text()).toContain('Resolved')
        expect(wrapper.find('tbody').text()).not.toContain('Open')

        wrapper.unmount()
    })

    it('keeps the selection and shows the error when an inertia bulk action fails', async () => {
        const wrapper = mount(TableBuilder, {props: {table: bulkTable()}, attachTo: document.body})

        await selectFirstRowAndRun(wrapper)

        postedOptions().onError({ids: 'Pick at least one row.'})
        await flush()

        expect(selectionBar(wrapper)).toBe(true)
        expect(wrapper.text()).toContain('Pick at least one row.')

        wrapper.unmount()
    })

    function paginatedBulkTable(overrides: Record<string, unknown> = {}): TableData {
        return {
            ...bulkTable(),
            pagination: {current_page: 1, from: 1, to: 2, total: 40, per_page: 2, last_page: 20, links: []},
            ...overrides,
        } as unknown as TableData
    }

    it.each([
        ['shows every result on one page', {total: 2, last_page: 1}, {}, true],
        ['hides on one page when the server asks for it', {total: 2, last_page: 1}, {hidesPaginationOnSinglePage: true}, false],
        ['stays on several pages when single pages are hidden', {total: 40, last_page: 20}, {hidesPaginationOnSinglePage: true}, true],
        ['hides without results', {from: null, to: null, total: 0, last_page: 1}, {}, false],
    ])('pagination %s', (_description, pagination, overrides, visible) => {
        const wrapper = mount(TableBuilder, {
            props: {
                table: paginatedBulkTable({
                    pagination: {current_page: 1, from: 1, to: 2, per_page: 25, links: [], ...pagination},
                    ...overrides,
                }),
                paginationPosition: 'both',
            },
        })

        expect(wrapper.find('[data-testid="table-count"]').exists()).toBe(visible)
        expect(wrapper.find('[data-testid="table-top-count"]').exists()).toBe(visible)
    })

    function menuItem(text: string): HTMLElement {
        return Array.from(document.querySelectorAll<HTMLElement>('[role="menuitem"]')).find((element) => element.textContent?.trim() === text)!
    }

    async function selectAllResults(wrapper: ReturnType<typeof mount>) {
        await wrapper.find('thead .cursor-pointer').trigger('click')
        await flush()

        menuItem('select_all_results').click()
        await flush()
    }

    async function runAction(wrapper: ReturnType<typeof mount>, label = 'Resolve') {
        await wrapper.findAll('button').find((button) => button.text() === 'title')!.trigger('click')
        await flush()

        menuItem(label).click()
        await flush()
    }

    it('posts all results with the current state of the page when every result is selected', async () => {
        window.history.replaceState({}, '', '/lines?lines_filter%5Bstatus%5D=open&signature=x')

        const wrapper = mount(TableBuilder, {props: {table: paginatedBulkTable()}, attachTo: document.body})

        await selectAllResults(wrapper)

        expect(wrapper.text()).toContain('selected_count')

        await runAction(wrapper)

        expect(router.post).toHaveBeenCalledWith(bulkUrl, {ids: ['*'], state: 'lines_filter%5Bstatus%5D=open'}, expect.anything())

        wrapper.unmount()
        window.history.replaceState({}, '', '/')
    })

    it('asks the confirm prop with the texts of the action before posting', async () => {
        const confirm = vi.fn().mockResolvedValue(true)
        const table = bulkTable()
        table.bulkActions[0] = {...table.bulkActions[0], confirm: 'Resolve these errors?', confirmText: 'They disappear from the list.', confirmButton: 'Resolve', cancelButton: 'Keep'}

        const wrapper = mount(TableBuilder, {props: {table, confirm}, attachTo: document.body})

        await selectFirstRowAndRun(wrapper)

        expect(confirm).toHaveBeenCalledWith('Resolve these errors?', {text: 'They disappear from the list.', confirmButton: 'Resolve', cancelButton: 'Keep'})
        expect(router.post).toHaveBeenCalledWith(bulkUrl, {ids: ['a']}, expect.anything())

        wrapper.unmount()
    })

    it('does not post a bulk action that is not confirmed', async () => {
        const confirm = vi.fn().mockResolvedValue(false)
        const table = bulkTable()
        table.bulkActions[0] = {...table.bulkActions[0], confirm: true}

        const wrapper = mount(TableBuilder, {props: {table, confirm}, attachTo: document.body})

        await selectFirstRowAndRun(wrapper)

        expect(confirm).toHaveBeenCalledWith('confirm', expect.anything())
        expect(router.post).not.toHaveBeenCalled()
        expect(selectionBar(wrapper)).toBe(true)

        wrapper.unmount()
    })

    it('asks in its own dialog when no confirm handler is set, never the browser dialog', async () => {
        const nativeConfirm = vi.spyOn(window, 'confirm')
        const table = bulkTable()
        table.bulkActions[0] = {...table.bulkActions[0], confirm: 'Resolve?', confirmText: 'Sure?', confirmButton: 'Resolve', cancelButton: 'Keep'}

        const wrapper = mount(TableBuilder, {props: {table}, attachTo: document.body})

        await selectFirstRowAndRun(wrapper)

        const dialog = document.body.querySelector('[data-confirm-dialog]')

        expect(dialog?.textContent).toContain('Resolve?')
        expect(dialog?.textContent).toContain('Sure?')
        expect(dialog?.querySelector('[data-confirm-accept]')?.textContent?.trim()).toBe('Resolve')
        expect(router.post).not.toHaveBeenCalled()

        ;(dialog?.querySelector('[data-confirm-accept]') as HTMLButtonElement).click()
        await flush()

        expect(router.post).toHaveBeenCalledWith(bulkUrl, {ids: ['a']}, expect.anything())
        expect(nativeConfirm).not.toHaveBeenCalled()

        nativeConfirm.mockRestore()
        wrapper.unmount()
    })

    it('does not post when its own confirm dialog is cancelled', async () => {
        const table = bulkTable()
        table.bulkActions[0] = {...table.bulkActions[0], confirm: 'Resolve?', confirmText: ''}

        const wrapper = mount(TableBuilder, {props: {table}, attachTo: document.body})

        await selectFirstRowAndRun(wrapper)

        ;(document.body.querySelector('[data-confirm-dialog] [data-confirm-cancel]') as HTMLButtonElement).click()
        await flush()

        expect(router.post).not.toHaveBeenCalled()
        expect(document.body.querySelector('[data-confirm-dialog]')).toBeNull()
        expect(selectionBar(wrapper)).toBe(true)

        wrapper.unmount()
    })

    describe('over http', () => {
        const fetchMock = vi.fn()

        beforeEach(() => {
            fetchMock.mockReset()
            vi.stubGlobal('fetch', fetchMock)
        })

        afterEach(() => {
            vi.unstubAllGlobals()
        })

        function mountHttp(fetcher: ReturnType<typeof vi.fn>) {
            return mount(TableBuilder, {
                props: {table: bulkTable([]), transport: 'http', source: '/lines', fetcher},
                attachTo: document.body,
            })
        }

        it('clears the selection and refetches the rows after a successful bulk action', async () => {
            const fetcher = vi.fn()
                .mockResolvedValueOnce({data: [{id: 'a', name: 'Open'}]})
                .mockResolvedValueOnce({data: [{id: 'a', name: 'Resolved'}]})
            fetchMock.mockResolvedValue(new Response(JSON.stringify({performed: true}), {status: 200}))

            const wrapper = mountHttp(fetcher)
            await flush()

            await selectFirstRowAndRun(wrapper)
            await flush()

            expect(fetchMock).toHaveBeenCalledWith(bulkUrl, expect.objectContaining({method: 'POST', body: JSON.stringify({ids: ['a']})}))
            expect(fetcher).toHaveBeenCalledTimes(2)
            expect(selectionBar(wrapper)).toBe(false)
            expect(wrapper.find('tbody').text()).toContain('Resolved')

            wrapper.unmount()
        })

        it('posts all results with the sort, search and filters it is showing', async () => {
            const fetcher = vi.fn().mockResolvedValue({
                data: [{id: 'a', name: 'Open'}, {id: 'b', name: 'Second'}],
                pagination: {current_page: 1, from: 1, to: 2, total: 40, per_page: 2, last_page: 20, links: []},
            })
            fetchMock.mockResolvedValue(new Response(JSON.stringify({performed: true}), {status: 200}))

            const table = {
                ...bulkTable([]),
                filters: [{key: 'status', label: 'Status', options: {open: 'Open'}, value: 'open', type: 'select'}],
            } as unknown as TableData

            const wrapper = mount(TableBuilder, {
                props: {table, transport: 'http', source: '/lines', fetcher},
                attachTo: document.body,
            })
            await flush()

            await selectAllResults(wrapper)
            await runAction(wrapper)
            await flush()

            expect(fetchMock).toHaveBeenCalledWith(bulkUrl, expect.objectContaining({
                body: JSON.stringify({ids: ['*'], state: 'lines_filter%5Bstatus%5D=open'}),
            }))

            wrapper.unmount()
        })

        it('keeps the selection and shows the server error when the bulk action fails', async () => {
            const fetcher = vi.fn().mockResolvedValue({data: [{id: 'a', name: 'Open'}]})
            fetchMock.mockResolvedValue(new Response(JSON.stringify({message: 'Invalid', errors: {ids: ['Pick at least one row.']}}), {status: 422}))

            const wrapper = mountHttp(fetcher)
            await flush()

            await selectFirstRowAndRun(wrapper)
            await flush()

            expect(fetcher).toHaveBeenCalledTimes(1)
            expect(selectionBar(wrapper)).toBe(true)
            expect(wrapper.text()).toContain('Pick at least one row.')

            wrapper.unmount()
        })
    })
})

describe('TableBuilder row keys and selection', () => {
    const bulkUrl = '/table/bulk-action?signature=x'

    beforeEach(() => {
        vi.mocked(router.post).mockClear()
    })

    function keyedTable(rows: any[], overrides: Record<string, unknown> = {}): TableData {
        return {
            ...tableData(),
            data: rows,
            bulkActions: [{key: '0', label: 'Resolve', url: bulkUrl, confirm: false, confirmText: '', confirmButton: '', cancelButton: '', requirePassword: false}],
            filters: [{key: 'status', label: 'Status', options: {}, value: 'open', type: 'select'}],
            searchInputs: {global: {key: 'global', label: 'Search', value: ''}},
            pagination: {current_page: 1, from: 1, to: 2, total: 4, per_page: 2, last_page: 2, links: []},
            ...overrides,
        } as unknown as TableData
    }

    const uuidRows = [{uuid: 'u-1', name: 'First'}, {uuid: 'u-2', name: 'Second'}]

    function rowCheckboxes(wrapper: ReturnType<typeof mount>) {
        return wrapper.findAll('tbody [role="checkbox"]')
    }

    function checkedStates(wrapper: ReturnType<typeof mount>): string[] {
        return rowCheckboxes(wrapper).map((checkbox) => checkbox.attributes('data-state') ?? '')
    }

    function menuItem(text: string): HTMLElement {
        return Array.from(document.querySelectorAll<HTMLElement>('[role="menuitem"]')).find((element) => element.textContent?.trim() === text)!
    }

    async function runAction(wrapper: ReturnType<typeof mount>) {
        await wrapper.findAll('button').find((button) => button.text() === 'title')!.trigger('click')
        await flush()

        menuItem('Resolve').click()
        await flush()
    }

    function postedIds(): unknown {
        return (vi.mocked(router.post).mock.calls.at(-1)![1] as any).ids
    }

    describe('with shift held', () => {
        const rows = [{id: 'a'}, {id: 'b'}, {id: 'c'}, {id: 'd'}, {id: 'e'}]

        function rangeTable(overrides: Record<string, unknown> = {}): TableData {
            return keyedTable(rows, {pagination: {current_page: 1, from: 1, to: 5, total: 10, per_page: 5, last_page: 2, links: []}, ...overrides})
        }

        it('selects every row between the last clicked row and this one', async () => {
            const wrapper = mount(TableBuilder, {props: {table: rangeTable()}, attachTo: document.body})

            await rowCheckboxes(wrapper)[1].trigger('click')
            await rowCheckboxes(wrapper)[3].trigger('click', {shiftKey: true})

            expect(checkedStates(wrapper)).toEqual(['unchecked', 'checked', 'checked', 'checked', 'unchecked'])

            await rowCheckboxes(wrapper)[0].trigger('click', {shiftKey: true})

            expect(checkedStates(wrapper)).toEqual(['checked', 'checked', 'checked', 'checked', 'unchecked'])

            wrapper.unmount()
        })

        it('unselects the range when the clicked row was selected', async () => {
            const wrapper = mount(TableBuilder, {props: {table: rangeTable()}, attachTo: document.body})

            for (const index of [0, 1, 2, 3, 4]) {
                await rowCheckboxes(wrapper)[index].trigger('click')
            }

            await rowCheckboxes(wrapper)[3].trigger('click')
            await rowCheckboxes(wrapper)[1].trigger('click', {shiftKey: true})

            expect(checkedStates(wrapper)).toEqual(['checked', 'unchecked', 'unchecked', 'unchecked', 'checked'])

            wrapper.unmount()
        })

        it('toggles only the clicked row without an earlier click', async () => {
            const wrapper = mount(TableBuilder, {props: {table: rangeTable()}, attachTo: document.body})

            await rowCheckboxes(wrapper)[2].trigger('click', {shiftKey: true})

            expect(checkedStates(wrapper)).toEqual(['unchecked', 'unchecked', 'checked', 'unchecked', 'unchecked'])

            wrapper.unmount()
        })

        it('toggles only the clicked row when the last clicked row is on another page', async () => {
            const wrapper = mount(TableBuilder, {props: {table: rangeTable()}, attachTo: document.body})

            await rowCheckboxes(wrapper)[0].trigger('click')
            await wrapper.setProps({table: rangeTable({
                data: [{id: 'f'}, {id: 'g'}, {id: 'h'}, {id: 'i'}, {id: 'j'}],
                pagination: {current_page: 2, from: 6, to: 10, total: 10, per_page: 5, last_page: 2, links: []},
            })})
            await rowCheckboxes(wrapper)[3].trigger('click', {shiftKey: true})

            expect(checkedStates(wrapper)).toEqual(['unchecked', 'unchecked', 'unchecked', 'checked', 'unchecked'])

            await runAction(wrapper)

            expect(postedIds()).toEqual(['a', 'i'])

            wrapper.unmount()
        })

        it('unselects a range from all selected results and keeps the rest of the page', async () => {
            const wrapper = mount(TableBuilder, {props: {table: rangeTable()}, attachTo: document.body})

            await wrapper.find('thead .cursor-pointer').trigger('click')
            await flush()
            menuItem('select_all_results').click()
            await flush()

            expect(checkedStates(wrapper)).toEqual(['checked', 'checked', 'checked', 'checked', 'checked'])

            await rowCheckboxes(wrapper)[1].trigger('click')
            await rowCheckboxes(wrapper)[3].trigger('click', {shiftKey: true})

            expect(checkedStates(wrapper)).toEqual(['checked', 'unchecked', 'unchecked', 'unchecked', 'checked'])

            wrapper.unmount()
        })

        it('posts the rows of a selected range', async () => {
            const wrapper = mount(TableBuilder, {props: {table: rangeTable()}, attachTo: document.body})

            await rowCheckboxes(wrapper)[4].trigger('click')
            await rowCheckboxes(wrapper)[2].trigger('click', {shiftKey: true})
            await runAction(wrapper)

            expect(postedIds()).toEqual(['e', 'c', 'd'])

            wrapper.unmount()
        })
    })

    it('posts the values of the row key of the table', async () => {
        const wrapper = mount(TableBuilder, {props: {table: keyedTable(uuidRows, {rowKey: 'uuid'})}, attachTo: document.body})

        await rowCheckboxes(wrapper)[1].trigger('click')
        await runAction(wrapper)

        expect(postedIds()).toEqual(['u-2'])

        wrapper.unmount()
    })

    it('posts a row whose key is zero', async () => {
        const wrapper = mount(TableBuilder, {props: {table: keyedTable([{id: 0, name: 'Zero'}, {id: 1, name: 'One'}])}, attachTo: document.body})

        await rowCheckboxes(wrapper)[0].trigger('click')
        await runAction(wrapper)

        expect(postedIds()).toEqual([0])

        wrapper.unmount()
    })

    it('keeps the selection on its row when the rows come back in another order', async () => {
        const wrapper = mount(TableBuilder, {props: {table: keyedTable(uuidRows, {rowKey: 'uuid'})}, attachTo: document.body})

        await rowCheckboxes(wrapper)[0].trigger('click')
        await wrapper.setProps({table: keyedTable([...uuidRows].reverse(), {rowKey: 'uuid'})})

        expect(checkedStates(wrapper)).toEqual(['unchecked', 'checked'])

        wrapper.unmount()
    })

    it('keeps the selection across pages and posts the rows of every page', async () => {
        const wrapper = mount(TableBuilder, {props: {table: keyedTable(uuidRows, {rowKey: 'uuid'})}, attachTo: document.body})

        await rowCheckboxes(wrapper)[0].trigger('click')
        await wrapper.setProps({table: keyedTable([{uuid: 'u-3', name: 'Third'}, {uuid: 'u-4', name: 'Fourth'}], {
            rowKey: 'uuid',
            pagination: {current_page: 2, from: 3, to: 4, total: 4, per_page: 2, last_page: 2, links: []},
        })})

        expect(checkedStates(wrapper)).toEqual(['unchecked', 'unchecked'])

        await rowCheckboxes(wrapper)[1].trigger('click')
        await runAction(wrapper)

        expect(postedIds()).toEqual(['u-1', 'u-4'])

        wrapper.unmount()
    })

    it('clears the selection when a filter changes', async () => {
        const wrapper = mount(TableBuilder, {props: {table: keyedTable(uuidRows, {rowKey: 'uuid'})}, attachTo: document.body})

        await rowCheckboxes(wrapper)[0].trigger('click')
        await wrapper.setProps({table: keyedTable(uuidRows, {
            rowKey: 'uuid',
            filters: [{key: 'status', label: 'Status', options: {}, value: 'closed', type: 'select'}],
        })})

        expect(checkedStates(wrapper)).toEqual(['unchecked', 'unchecked'])
        expect(wrapper.text()).not.toContain('selected_count')

        wrapper.unmount()
    })

    it('clears all selected results when the search changes', async () => {
        const wrapper = mount(TableBuilder, {props: {table: keyedTable(uuidRows, {rowKey: 'uuid'})}, attachTo: document.body})

        await wrapper.find('thead .cursor-pointer').trigger('click')
        await flush()
        menuItem('select_all_results').click()
        await flush()

        expect(checkedStates(wrapper)).toEqual(['checked', 'checked'])

        await wrapper.setProps({table: keyedTable(uuidRows, {
            rowKey: 'uuid',
            searchInputs: {global: {key: 'global', label: 'Search', value: 'sec'}},
        })})

        expect(checkedStates(wrapper)).toEqual(['unchecked', 'unchecked'])
        expect(wrapper.text()).not.toContain('selected_count')

        wrapper.unmount()
    })

    it('emits the row key with row-click', async () => {
        const onRowClick = vi.fn()
        const wrapper = mount(TableBuilder, {props: {table: keyedTable(uuidRows, {rowKey: 'uuid', bulkActions: []}), onRowClick}})

        await wrapper.findAll('tbody tr')[1].find('[data-column-key="name"]').trigger('click')

        expect(onRowClick.mock.calls[0][0]).toMatchObject({index: 1, key: 'u-2'})
    })

    it('posts the uuid of a moved row', async () => {
        const wrapper = mount(TableBuilder, {props: {table: keyedTable(uuidRows, {
            rowKey: 'uuid',
            bulkActions: [],
            reorder: {column: 'sort_order', key: 'uuid', url: '/reorder'},
        })}})

        await wrapper.findAll('[data-reorder-handle]')[1].trigger('dragstart', {dataTransfer: dataTransfer()})
        await wrapper.findAll('tbody tr')[0].trigger('dragover')
        await wrapper.findAll('tbody tr')[0].trigger('drop')

        expect(router.post).toHaveBeenCalledWith('/reorder', {id: 'u-2', to: 'u-1'}, expect.anything())
    })

    const escapedRows = [
        {code: 'A&amp;B', __key: 'A&B', name: 'First'},
        {code: '&lt;2&gt;', __key: '<2>', name: 'Second'},
    ]

    it('posts the raw key of a row instead of its escaped cell value', async () => {
        const wrapper = mount(TableBuilder, {props: {table: keyedTable(escapedRows, {rowKey: 'code'})}, attachTo: document.body})

        await rowCheckboxes(wrapper)[0].trigger('click')
        await runAction(wrapper)

        expect(postedIds()).toEqual(['A&B'])

        wrapper.unmount()
    })

    it('emits and reorders by the raw key of a row', async () => {
        const onRowClick = vi.fn()
        const wrapper = mount(TableBuilder, {props: {table: keyedTable(escapedRows, {
            rowKey: 'code',
            bulkActions: [],
            reorder: {column: 'sort_order', key: 'code', url: '/reorder'},
        }), onRowClick}})

        await wrapper.findAll('tbody tr')[1].find('[data-column-key="name"]').trigger('click')

        expect(onRowClick.mock.calls[0][0]).toMatchObject({key: '<2>'})

        await wrapper.findAll('[data-reorder-handle]')[1].trigger('dragstart', {dataTransfer: dataTransfer()})
        await wrapper.findAll('tbody tr')[0].trigger('dragover')
        await wrapper.findAll('tbody tr')[0].trigger('drop')

        expect(router.post).toHaveBeenCalledWith('/reorder', {id: '<2>', to: 'A&B'}, expect.anything())
    })
})

describe('TableBuilder toolbar', () => {
    it('gives the filter toggle an accessible name', () => {
        const table = tableData()
        table.filters = [{key: 'status', label: 'Status', options: {open: 'Open'}, value: null, type: 'select'}]

        const toggle = mount(TableBuilder, {props: {table}}).find('[data-filter-toggle]')

        expect(toggle.attributes('aria-label')).toBe('toggle')
    })

    it('shows the column toggle while a column can be hidden', () => {
        const table = tableData()
        table.columns = [{...column('name'), can_be_hidden: true}]

        expect(mount(TableBuilder, {props: {table}}).text()).toContain('columns')
    })

    it('hides the column toggle when the table turns it off or no column can be hidden', () => {
        const turnedOff = tableData()
        turnedOff.columns = [{...column('name'), can_be_hidden: true}]
        turnedOff.columnToggle = false

        expect(mount(TableBuilder, {props: {table: turnedOff}}).text()).not.toContain('columns')
        expect(mount(TableBuilder, {props: {table: tableData()}}).text()).not.toContain('columns')
    })
})

describe('TableBuilder boolean columns', () => {
    afterEach(() => {
        page.props = {}
    })

    it('names the boolean icons with the translated yes and no', () => {
        page.props = {vue_table_builder_table_translations: {export: {yes: 'Ja', no: 'Nee'}}}

        const table = tableData()
        table.data = [{id: 'a', name: 'First', done: true}, {id: 'b', name: 'Second', done: false}]
        table.columns = [{...column('done'), boolean: true}]

        const labels = mount(TableBuilder, {props: {table}})
            .findAll('tbody [role="img"]')
            .map((icon) => icon.attributes('aria-label'))

        expect(labels).toEqual(['Ja', 'Nee'])
    })
})

describe('TableBuilder test hooks', () => {
    it('marks every data row and the empty state', () => {
        const filled = mount(TableBuilder, {props: {table: tableData()}})
        const empty = mount(TableBuilder, {props: {table: {...tableData(), data: []}}})

        expect(filled.findAll('[data-testid="table-row"]')).toHaveLength(3)
        expect(empty.find('[data-testid="table-empty"]').exists()).toBe(true)
    })

    it('gives each text filter a test id behind the filter toggle', () => {
        const table = {...tableData(), filters: [{key: 'name', label: 'Name', type: 'text', value: ''}]}
        const wrapper = mount(TableBuilder, {props: {table}})

        expect(wrapper.find('[data-testid="table-filter"]').exists()).toBe(true)
    })
})

describe('TableBuilder loading state', () => {
    it('shows skeleton rows instead of the empty state until the first http response arrives', async () => {
        let resolve: (value: unknown) => void = () => {}
        const fetcher = vi.fn(() => new Promise((done) => {
            resolve = done
        }))

        const wrapper = mount(TableBuilder, {
            props: {table: {...tableData(), data: []}, transport: 'http', source: '/items', fetcher},
        })

        await new Promise((done) => setTimeout(done))

        expect(wrapper.findAll('[data-testid="table-loading"]')).toHaveLength(1)
        expect(wrapper.find('[data-testid="table-empty"]').exists()).toBe(false)

        resolve({data: [], pagination: null})
        await new Promise((done) => setTimeout(done))

        expect(wrapper.find('[data-testid="table-loading"]').exists()).toBe(false)
        expect(wrapper.find('[data-testid="table-empty"]').exists()).toBe(true)
    })

    it('keeps the rows on screen while a reload is running', async () => {
        let resolve: (value: unknown) => void = () => {}
        const rows = {data: [{id: 'a', name: 'First'}], pagination: null}
        const fetcher = vi.fn()
            .mockResolvedValueOnce(rows)
            .mockImplementationOnce(() => new Promise((done) => {
                resolve = done
            }))

        const wrapper = mount(TableBuilder, {
            props: {table: {...tableData(), data: []}, transport: 'http', source: '/items', fetcher},
        })

        await new Promise((done) => setTimeout(done))
        ;(wrapper.vm as unknown as {reload: () => void}).reload()
        await new Promise((done) => setTimeout(done))

        expect(wrapper.findAll('[data-testid="table-row"]')).toHaveLength(1)
        expect(wrapper.find('[data-testid="table-loading"]').exists()).toBe(false)

        resolve(rows)
    })
    it('disables the preset and toggle segments while a request is running', async () => {
        let resolve: (value: unknown) => void = () => {}
        const table = {...tableData(), data: []}
        table.filters = [
            {
                key: 'status',
                label: 'Status',
                options: {open: 'Open', closed: 'Closed'},
                value: null,
                type: 'select',
                multiple: true,
                presets: [{label: 'Done', values: ['closed']}],
            },
            {
                key: 'scope',
                label: 'Scope',
                options: {mine: 'Mine', all: 'All'},
                value: 'mine',
                type: 'select',
                toggle: true,
            },
        ]
        const fetcher = vi.fn(() => new Promise((done) => {
            resolve = done
        }))

        const wrapper = mount(TableBuilder, {props: {table, transport: 'http', source: '/items', fetcher}})

        await new Promise((done) => setTimeout(done))

        const segments = (): HTMLButtonElement[] => wrapper.findAll<HTMLButtonElement>('[data-filter-segment]').map((segment) => segment.element)

        expect(segments()).toHaveLength(3)
        expect(segments().every((segment) => segment.disabled)).toBe(true)

        resolve({data: [], pagination: null})
        await new Promise((done) => setTimeout(done))

        expect(segments().every((segment) => !segment.disabled)).toBe(true)
    })
})

describe('TableBuilder row links', () => {
    function linkedTable(): TableData {
        const table = tableData()
        table.columns = [column('name'), column('status')]
        table.data = [{id: 'a', name: '<strong>First</strong> &amp; co&#33;', status: 'open'}, {id: 'b', name: 'Second', status: 'open'}]
        table.rowLinks = ['/lines/a', null]
        table.rowLinkType = 'link'

        return table
    }

    beforeEach(() => {
        vi.mocked(router.visit).mockClear()
    })

    it('renders a focusable link named after the row in the first cell of a linked row only', () => {
        const wrapper = mount(TableBuilder, {props: {table: linkedTable()}})

        const rows = wrapper.findAll('tbody tr')
        const link = rows[0].find('td[data-column-key="name"] a[data-row-link]')

        expect(link.attributes('href')).toBe('/lines/a')
        expect(link.text()).toBe('First & co!')
        expect(rows[0].findAll('a[data-row-link]')).toHaveLength(1)
        expect(rows[1].find('a[data-row-link]').exists()).toBe(false)
    })

    it('follows the row link once when the link is activated', async () => {
        const wrapper = mount(TableBuilder, {props: {table: linkedTable()}})

        await wrapper.find('a[data-row-link]').trigger('click')

        expect(router.visit).toHaveBeenCalledTimes(1)
        expect(router.visit).toHaveBeenCalledWith('/lines/a')
    })

    it('leaves a modified click on the link to the browser', async () => {
        const wrapper = mount(TableBuilder, {props: {table: linkedTable()}})

        await wrapper.find('a[data-row-link]').trigger('click', {ctrlKey: true})

        expect(router.visit).not.toHaveBeenCalled()
    })

    it('follows the row link from any cell but not from a button or link inside it', async () => {
        const wrapper = mount(TableBuilder, {
            props: {table: linkedTable()},
            slots: {
                'cell-status': () => [h('button', {class: 'inline-button'}, 'toggle'), h('span', {class: 'plain'}, 'open')],
            },
        })

        await wrapper.find('.inline-button').trigger('click')
        expect(router.visit).not.toHaveBeenCalled()

        await wrapper.find('.plain').trigger('click')
        expect(router.visit).toHaveBeenCalledWith('/lines/a')
    })

    it.each([
        ['ctrl', {ctrlKey: true}],
        ['meta', {metaKey: true}],
        ['shift', {shiftKey: true}],
    ])('opens the row link in a new tab on a %s click on the row', async (_, modifier) => {
        const open = vi.spyOn(window, 'open').mockImplementation(() => null)

        try {
            const wrapper = mount(TableBuilder, {props: {table: linkedTable()}})

            await wrapper.find('td[data-column-key="status"]').trigger('click', modifier)

            expect(open).toHaveBeenCalledWith('/lines/a', '_blank', 'noopener')
            expect(router.visit).not.toHaveBeenCalled()
        } finally {
            open.mockRestore()
        }
    })

    it('opens the row link in a new tab on a middle click but ignores a right click', async () => {
        const open = vi.spyOn(window, 'open').mockImplementation(() => null)

        try {
            const wrapper = mount(TableBuilder, {props: {table: linkedTable()}})
            const cell = wrapper.find('td[data-column-key="status"]')

            await cell.trigger('auxclick', {button: 2})
            expect(open).not.toHaveBeenCalled()

            await cell.trigger('auxclick', {button: 1})
            expect(open).toHaveBeenCalledWith('/lines/a', '_blank', 'noopener')
            expect(router.visit).not.toHaveBeenCalled()
        } finally {
            open.mockRestore()
        }
    })

    it('does not open a new tab for a row without a link', async () => {
        const open = vi.spyOn(window, 'open').mockImplementation(() => null)

        try {
            const wrapper = mount(TableBuilder, {props: {table: linkedTable()}})
            const cell = wrapper.findAll('tbody tr')[1].find('td[data-column-key="status"]')

            await cell.trigger('click', {ctrlKey: true})
            await cell.trigger('auxclick', {button: 1})

            expect(open).not.toHaveBeenCalled()
        } finally {
            open.mockRestore()
        }
    })

    it('names the link after the row position when the first column has no text', () => {
        page.props = {vue_table_builder_table_translations: {row: 'rij'}}
        const table = linkedTable()
        table.data[0].name = ''

        try {
            const wrapper = mount(TableBuilder, {props: {table}})

            expect(wrapper.find('a[data-row-link]').text()).toBe('rij 1')
        } finally {
            page.props = {}
        }
    })

    it('leaves out the hidden link when the first cell already holds a link', () => {
        const table = linkedTable()
        table.data[0].name = '<a href="/elsewhere">First</a>'

        const wrapper = mount(TableBuilder, {props: {table}})

        expect(wrapper.find('[data-row-link]').exists()).toBe(false)
    })

    it('opens a modal row link through a button instead of a link', async () => {
        const table = linkedTable()
        table.rowLinkType = 'modal'
        const fetchMock = vi.fn().mockResolvedValue({json: () => Promise.resolve({component: 'Edit'})})
        vi.stubGlobal('fetch', fetchMock)

        try {
            const wrapper = mount(TableBuilder, {props: {table}})

            const button = wrapper.find('button[data-row-link]')
            await button.trigger('click')

            expect(button.attributes('type')).toBe('button')
            expect(wrapper.find('a[data-row-link]').exists()).toBe(false)
            expect(fetchMock).toHaveBeenCalledTimes(1)
            expect(fetchMock).toHaveBeenCalledWith('/lines/a', {headers: {Accept: 'application/json'}})
        } finally {
            vi.unstubAllGlobals()
        }
    })

    it('sends a non-get row link through the router with its method and a button instead of a link', async () => {
        const table = linkedTable()
        table.rowLinkMethod = 'post'

        const wrapper = mount(TableBuilder, {props: {table}})

        const button = wrapper.find('button[data-row-link]')
        await button.trigger('click')

        expect(wrapper.find('a[data-row-link]').exists()).toBe(false)
        expect(router.visit).toHaveBeenCalledTimes(1)
        expect(router.visit).toHaveBeenCalledWith('/lines/a', expect.objectContaining({method: 'post'}))

        await wrapper.find('td[data-column-key="status"]').trigger('click')

        expect(router.visit).toHaveBeenCalledTimes(2)
        expect(router.visit).toHaveBeenLastCalledWith('/lines/a', expect.objectContaining({method: 'post'}))
    })

    it('sends a non-get row link only once while its request is on its way', async () => {
        const table = linkedTable()
        table.rowLinkMethod = 'post'
        vi.mocked(router.visit).mockImplementation(((_url: string, options: {onStart?: () => void}) => options.onStart?.()) as never)

        try {
            const wrapper = mount(TableBuilder, {props: {table}})
            const cell = wrapper.find('td[data-column-key="status"]')

            await cell.trigger('click')
            await cell.trigger('click')

            expect(router.visit).toHaveBeenCalledTimes(1)
        } finally {
            vi.mocked(router.visit).mockReset()
        }
    })

    it('never opens a non-get row link in a new tab', async () => {
        const table = linkedTable()
        table.rowLinkMethod = 'post'
        const open = vi.spyOn(window, 'open').mockImplementation(() => null)

        try {
            const wrapper = mount(TableBuilder, {props: {table}})
            const cell = wrapper.find('td[data-column-key="status"]')

            await cell.trigger('auxclick', {button: 1})
            expect(router.visit).not.toHaveBeenCalled()

            await cell.trigger('click', {ctrlKey: true})

            expect(open).not.toHaveBeenCalled()
            expect(router.visit).toHaveBeenCalledWith('/lines/a', expect.objectContaining({method: 'post'}))
        } finally {
            open.mockRestore()
        }
    })

    it('opens a new tab link once, with noopener', async () => {
        const table = linkedTable()
        table.rowLinkTarget = '_blank'
        const open = vi.spyOn(window, 'open').mockReturnValue(null)

        try {
            const wrapper = mount(TableBuilder, {props: {table}})

            const link = wrapper.find('a[data-row-link]')
            await link.trigger('click')

            expect(link.attributes('target')).toBe('_blank')
            expect(link.attributes('rel')).toBe('noopener')
            expect(open).toHaveBeenCalledTimes(1)
            expect(open).toHaveBeenCalledWith('/lines/a', '_blank', 'noopener')
        } finally {
            open.mockRestore()
        }
    })

    it('does not emit row-click for a button inside a row without a link', async () => {
        const onRowClick = vi.fn()
        const wrapper = mount(TableBuilder, {
            props: {table: tableData(), onRowClick},
            slots: {'cell-name': () => h('button', {class: 'inline-button'}, 'toggle')},
        })

        await wrapper.find('.inline-button').trigger('click')

        expect(onRowClick).not.toHaveBeenCalled()
    })
})

describe('TableBuilder column links', () => {
    function columnLinkedTable(): TableData {
        const table = tableData()
        table.columns = [column('name'), column('count')]
        table.data = [{id: 'a', name: 'First', count: 3}, {id: 'b', name: 'Second', count: 0}]
        table.rowLinks = ['/lines/a', '/lines/b']
        table.rowLinkType = 'link'
        table.columnLinks = [{count: '/subscribers?list=a'}, {}]

        return table
    }

    beforeEach(() => {
        vi.mocked(router.visit).mockClear()
    })

    it('renders a cell with a url as a link on the rows that have one', () => {
        const wrapper = mount(TableBuilder, {props: {table: columnLinkedTable()}})

        const rows = wrapper.findAll('tbody tr')
        const link = rows[0].find('td[data-column-key="count"] a[data-column-link]')

        expect(link.attributes('href')).toBe('/subscribers?list=a')
        expect(link.text()).toBe('3')
        expect(rows[1].find('a[data-column-link]').exists()).toBe(false)
        expect(rows[1].find('td[data-column-key="count"]').text()).toBe('0')
    })

    it('visits the cell url instead of the row link when the cell link is clicked', async () => {
        const wrapper = mount(TableBuilder, {props: {table: columnLinkedTable()}})

        await wrapper.find('a[data-column-link]').trigger('click')

        expect(router.visit).toHaveBeenCalledTimes(1)
        expect(router.visit).toHaveBeenCalledWith('/subscribers?list=a')
    })

    it('leaves a modified click on the cell link to the browser without following the row link', async () => {
        const wrapper = mount(TableBuilder, {props: {table: columnLinkedTable()}})

        await wrapper.find('a[data-column-link]').trigger('click', {ctrlKey: true})

        expect(router.visit).not.toHaveBeenCalled()
    })

    it('renders no cell link when the cell value already holds a link', () => {
        const table = columnLinkedTable()
        table.data = [{id: 'a', name: 'First', count: '<a href="/elsewhere">3</a>'}, {id: 'b', name: 'Second', count: 0}]

        const wrapper = mount(TableBuilder, {props: {table}})

        expect(wrapper.find('a[data-column-link]').exists()).toBe(false)
        expect(wrapper.find('td[data-column-key="count"] a').attributes('href')).toBe('/elsewhere')
    })

    it('renders no hidden row link when the first cell already links', () => {
        const table = columnLinkedTable()
        table.columnLinks = [{name: '/lines/a/detail'}, {}]

        const wrapper = mount(TableBuilder, {props: {table}})
        const rows = wrapper.findAll('tbody tr')

        expect(rows[0].find('a[data-row-link]').exists()).toBe(false)
        expect(rows[1].find('a[data-row-link]').exists()).toBe(true)
    })
})

describe('TableBuilder bulk actions always visible', () => {
    beforeEach(() => {
        page.props = {vue_table_builder_table_translations: {bulk_actions: {selected_count: ':count selected', selected_simple: ':count :type selected'}}}
    })

    afterEach(() => {
        page.props = {}
    })

    function bulkTable(overrides: Record<string, unknown> = {}): TableData {
        return {
            ...tableData(),
            bulkActions: [{key: '0', label: 'Resolve', url: '/bulk', confirm: false, confirmText: '', confirmButton: '', cancelButton: '', requirePassword: false}],
            ...overrides,
        } as unknown as TableData
    }

    function bulkButton(wrapper: ReturnType<typeof mount>) {
        return wrapper.find('[data-bulk-actions-bar]').findAll('button').find((button) => button.text() === 'title')!
    }

    it.each(['table', 'grid'])('shows the bar with a disabled button before a row is selected in the %s layout', (layout) => {
        const wrapper = mount(TableBuilder, {props: {table: bulkTable({bulkActionsAlwaysVisible: true, layout})}})

        expect(wrapper.find('[data-bulk-actions-bar]').exists()).toBe(true)
        expect(wrapper.find('[data-bulk-actions-bar]').text()).toContain('0 selected')
        expect(bulkButton(wrapper).attributes('disabled')).toBeDefined()
    })

    it('counts the selection with the noun of the table, singular for one row', async () => {
        const wrapper = mount(TableBuilder, {props: {table: bulkTable({bulkActionsAlwaysVisible: true, selectionNoun: {singular: 'message', plural: 'messages'}})}})
        const count = () => wrapper.find('[data-bulk-selected-count]').text()

        expect(count()).toBe('0 messages selected')

        await wrapper.find('tbody [role="checkbox"]').trigger('click')
        await flush()

        expect(count()).toBe('1 message selected')
    })

    it('enables the button once a row is selected', async () => {
        const wrapper = mount(TableBuilder, {props: {table: bulkTable({bulkActionsAlwaysVisible: true})}})

        await wrapper.find('tbody [role="checkbox"]').trigger('click')
        await flush()

        expect(bulkButton(wrapper).attributes('disabled')).toBeUndefined()
    })

    it('hides the bar before a row is selected without the flag', () => {
        const wrapper = mount(TableBuilder, {props: {table: bulkTable()}})

        expect(wrapper.find('[data-bulk-actions-bar]').exists()).toBe(false)
    })

    it('hides the bar of a table without bulk actions even with the flag', () => {
        const wrapper = mount(TableBuilder, {props: {table: {...tableData(), bulkActionsAlwaysVisible: true}}})

        expect(wrapper.find('[data-bulk-actions-bar]').exists()).toBe(false)
    })
})

describe('TableBuilder bulk action buttons and selection presets', () => {
    const action = {url: '/bulk', confirm: false, confirmText: '', confirmButton: '', cancelButton: '', requirePassword: false}

    beforeEach(() => {
        vi.mocked(router.post).mockClear()
    })

    afterEach(() => {
        delete (window as {matchMedia?: unknown}).matchMedia
        document.body.innerHTML = ''
    })

    function presetTable(overrides: Record<string, unknown> = {}): TableData {
        return {
            ...tableData(),
            data: [
                {id: 'a', name: 'First', __selectionPresets: ['0']},
                {id: 'b', name: 'Second'},
                {id: 'c', name: 'Third', __selectionPresets: ['0']},
            ],
            bulkActionsAlwaysVisible: true,
            bulkActions: [
                {...action, key: '0', label: 'Archive', button: true},
                {...action, key: '1', label: 'Delete', button: true},
            ],
            selectionPresets: [{key: '0', label: 'Select unread'}, {key: '1', label: 'Select flagged'}],
            ...overrides,
        } as unknown as TableData
    }

    function bar(wrapper: ReturnType<typeof mount>) {
        return wrapper.find('[data-bulk-actions-bar]')
    }

    function barButton(wrapper: ReturnType<typeof mount>, text: string) {
        return bar(wrapper).findAll('button').find((button) => button.text() === text)
    }

    function selectedRowCount(wrapper: ReturnType<typeof mount>): number {
        return wrapper.findAll('tbody [role="checkbox"]').filter((checkbox) => checkbox.attributes('aria-checked') === 'true').length
    }

    function compactScreen(): void {
        window.matchMedia = vi.fn((query: string) => ({
            matches: query.includes('pointer: coarse'),
            media: query,
            onchange: null,
            addEventListener: () => {},
            removeEventListener: () => {},
            addListener: () => {},
            removeListener: () => {},
            dispatchEvent: () => true,
        })) as unknown as typeof window.matchMedia
    }

    it.each(['table', 'grid'])('shows the button actions on the bar, disabled until a row is selected, in the %s layout', async (layout) => {
        const wrapper = mount(TableBuilder, {props: {table: presetTable({layout})}})

        expect(barButton(wrapper, 'Archive')!.attributes('disabled')).toBeDefined()
        expect(barButton(wrapper, 'Delete')!.attributes('disabled')).toBeDefined()

        await wrapper.findAll('[data-tile-checkbox], tbody [role="checkbox"]')[0].trigger('click')
        await flush()

        expect(barButton(wrapper, 'Archive')!.attributes('disabled')).toBeUndefined()
    })

    it('runs a button action on the selected rows', async () => {
        const wrapper = mount(TableBuilder, {props: {table: presetTable()}})

        await wrapper.find('tbody [role="checkbox"]').trigger('click')
        await flush()
        await barButton(wrapper, 'Delete')!.trigger('click')
        await flush()

        expect(router.post).toHaveBeenCalledWith('/bulk', {ids: ['a']}, expect.anything())
    })

    it('shows a clear selection button instead of the menu when every action is a button', async () => {
        const wrapper = mount(TableBuilder, {props: {table: presetTable()}})

        expect(barButton(wrapper, 'title')).toBeUndefined()
        expect(bar(wrapper).find('[data-bulk-selection-group] [data-bulk-clear-selection]').exists()).toBe(true)

        await wrapper.find('tbody [role="checkbox"]').trigger('click')
        await flush()
        await bar(wrapper).find('[data-bulk-clear-selection]').trigger('click')
        await flush()

        expect(selectedRowCount(wrapper)).toBe(0)
    })

    it('keeps the actions without the flag in the menu', async () => {
        const wrapper = mount(TableBuilder, {
            props: {table: presetTable({bulkActions: [{...action, key: '0', label: 'Archive', button: true}, {...action, key: '1', label: 'Export'}]})},
            attachTo: document.body,
        })

        expect(bar(wrapper).find('[data-bulk-action-group] [data-bulk-action-button]').text()).toBe('Archive')
        expect(barButton(wrapper, 'Export')).toBeUndefined()
        expect(bar(wrapper).find('[data-bulk-clear-selection]').exists()).toBe(false)

        await wrapper.find('tbody [role="checkbox"]').trigger('click')
        await flush()
        await barButton(wrapper, 'title')!.trigger('click')
        await flush()

        const items = Array.from(document.querySelectorAll('[role="menuitem"]')).map((item) => item.textContent?.trim())

        expect(items).toEqual(['Export', 'clear_selection'])

        wrapper.unmount()
    })

    it('folds the button actions into the menu on a touch screen', async () => {
        compactScreen()

        const wrapper = mount(TableBuilder, {props: {table: presetTable()}, attachTo: document.body})

        expect(barButton(wrapper, 'Archive')).toBeUndefined()
        expect(bar(wrapper).find('[data-bulk-clear-selection]').exists()).toBe(false)

        await wrapper.find('tbody [role="checkbox"]').trigger('click')
        await flush()
        await barButton(wrapper, 'title')!.trigger('click')
        await flush()

        const items = Array.from(document.querySelectorAll('[role="menuitem"]')).map((item) => item.textContent?.trim())

        expect(items).toEqual(['Archive', 'Delete', 'clear_selection'])

        wrapper.unmount()
    })

    it('selects exactly the rows on this page that match a preset', async () => {
        const wrapper = mount(TableBuilder, {props: {table: presetTable()}})

        await wrapper.findAll('tbody [role="checkbox"]')[1].trigger('click')
        await flush()
        await barButton(wrapper, 'Select unread')!.trigger('click')
        await flush()

        const checked = wrapper.findAll('tbody [role="checkbox"]').map((checkbox) => checkbox.attributes('aria-checked'))

        expect(checked).toEqual(['true', 'false', 'true'])
        expect(bar(wrapper).attributes('data-selected-count')).toBe('2')
    })

    it('disables a preset that matches no row on this page', () => {
        const wrapper = mount(TableBuilder, {props: {table: presetTable()}})

        expect(barButton(wrapper, 'Select flagged')!.attributes('disabled')).toBeDefined()
        expect(barButton(wrapper, 'Select unread')!.attributes('disabled')).toBeUndefined()
    })

    function iconStub(name: string) {
        return defineComponent({render: () => h('svg', {'data-icon': name})})
    }

    const icons = {archive: iconStub('archive'), 'list-checks': iconStub('list-checks')}

    it.each(['table', 'grid'])('shows the icons of the button actions and presets on the bar in the %s layout', (layout) => {
        const wrapper = mount(TableBuilder, {
            props: {
                table: presetTable({
                    layout,
                    bulkActions: [{...action, key: '0', label: 'Archive', button: true, icon: 'archive'}, {...action, key: '1', label: 'Delete', button: true}],
                    selectionPresets: [{key: '0', label: 'Select unread', icon: 'list-checks'}],
                }),
                rowActionIcons: icons,
            },
        })

        expect(barButton(wrapper, 'Archive')!.find('svg[data-icon="archive"]').exists()).toBe(true)
        expect(barButton(wrapper, 'Delete')!.find('svg[data-icon]').exists()).toBe(false)
        expect(barButton(wrapper, 'Select unread')!.find('svg[data-icon="list-checks"]').exists()).toBe(true)
    })

    it('shows the icon of an action folded into the menu', async () => {
        compactScreen()

        const wrapper = mount(TableBuilder, {
            props: {
                table: presetTable({bulkActions: [{...action, key: '0', label: 'Archive', button: true, icon: 'archive'}]}),
                rowActionIcons: icons,
            },
            attachTo: document.body,
        })

        await wrapper.find('tbody [role="checkbox"]').trigger('click')
        await flush()
        await barButton(wrapper, 'title')!.trigger('click')
        await flush()

        const archive = Array.from(document.querySelectorAll('[role="menuitem"]')).find((item) => item.textContent?.trim() === 'Archive')

        expect(archive?.querySelector('svg[data-icon="archive"]')).not.toBeNull()

        wrapper.unmount()
    })

    it('marks the bar with the number of selected rows', async () => {
        const wrapper = mount(TableBuilder, {props: {table: presetTable()}})

        expect(bar(wrapper).attributes('data-selected-count')).toBe('0')

        await wrapper.find('tbody [role="checkbox"]').trigger('click')
        await flush()

        expect(bar(wrapper).attributes('data-selected-count')).toBe('1')
    })
})
