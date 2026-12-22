import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import {router} from '@inertiajs/vue3'
import {mount} from '@vue/test-utils'
import TableBuilder from '../../resources/js/components/TableBuilder.vue'
import type {TableData} from '../../resources/js/types/table-builder'

vi.mock('@inertiajs/vue3', () => ({
    router: {get: vi.fn(), reload: vi.fn(), post: vi.fn(), visit: vi.fn()},
    usePage: () => ({props: {}}),
}))

function numberTable(value: string | null): TableData {
    return {
        name: 'lines',
        data: [],
        columns: [],
        filters: [{key: 'logins', label: 'Logins', options: {}, value, type: 'number', pinned: true}],
        searchInputs: {},
        perPageOptions: [],
        defaultSort: '',
        bulkActions: [],
        rowLinks: [],
        rowLinkType: '',
        rowLinkTarget: '_self',
    } as unknown as TableData
}

function visitedFilter(): string | null {
    const url = vi.mocked(router.get).mock.calls.at(-1)![0] as string

    return new URLSearchParams(url.split('?')[1]).get('lines_filter[logins]')
}

describe('TableBuilder number filters', () => {
    beforeEach(() => {
        vi.useFakeTimers()
        vi.mocked(router.get).mockClear()
        window.history.replaceState({}, '', '/lines')
    })

    afterEach(() => {
        vi.useRealTimers()
    })

    it('shows the min and max of the value in two number inputs', () => {
        const wrapper = mount(TableBuilder, {props: {table: numberTable('10..')}})

        const min = wrapper.find<HTMLInputElement>('[data-filter-key="logins.min"]')
        const max = wrapper.find<HTMLInputElement>('[data-filter-key="logins.max"]')

        expect(min.attributes('type')).toBe('number')
        expect(min.attributes('aria-label')).toBe('Logins min')
        expect(min.element.value).toBe('10')
        expect(max.element.value).toBe('')
    })

    it('applies the bounds as one min..max value after typing stops', async () => {
        const wrapper = mount(TableBuilder, {props: {table: numberTable(null)}})

        await wrapper.find('[data-filter-key="logins.min"]').setValue('2.5')
        await wrapper.find('[data-filter-key="logins.max"]').setValue('50')

        expect(router.get).not.toHaveBeenCalled()

        vi.advanceTimersByTime(400)

        expect(router.get).toHaveBeenCalledTimes(1)
        expect(visitedFilter()).toBe('2.5..50')
    })

    it('removes the filter when both bounds are empty', async () => {
        const wrapper = mount(TableBuilder, {props: {table: numberTable('..50')}})

        await wrapper.find('[data-filter-key="logins.max"]').setValue('')

        vi.advanceTimersByTime(400)

        expect(visitedFilter()).toBeNull()
    })
})
