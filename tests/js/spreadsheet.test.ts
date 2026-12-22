import {describe, expect, it} from 'vitest'
import {copyText, editorAllowsEmpty, moveCell, parseCellInput, parseTsv, toTsv} from '../../resources/js/lib/spreadsheet'
import type {CellEditor} from '../../resources/js/types/table-builder'

function editor(type: CellEditor['type'], overrides: Partial<CellEditor> = {}): CellEditor {
    return {type, options: [], decimals: 0, min: null, max: null, step: null, placeholder: null, ...overrides}
}

const size = {rows: 3, columns: 4}

describe('parseTsv', () => {
    it('splits rows on newlines and cells on tabs, dropping the trailing newline', () => {
        expect(parseTsv('a\tb\nc\td\n')).toEqual([['a', 'b'], ['c', 'd']])
    })

    it('reads windows line endings', () => {
        expect(parseTsv('a\tb\r\nc\td\r\n')).toEqual([['a', 'b'], ['c', 'd']])
    })

    it('keeps tabs, newlines and escaped quotes inside a quoted cell', () => {
        expect(parseTsv('"one\ttwo"\t"line 1\nline 2"\n"say ""hi"""\tplain')).toEqual([
            ['one\ttwo', 'line 1\nline 2'],
            ['say "hi"', 'plain'],
        ])
    })

    it('keeps a quote in the middle of an unquoted cell', () => {
        expect(parseTsv('5" screen\tok')).toEqual([['5" screen', 'ok']])
    })

    it('keeps empty cells and reads an empty clipboard as nothing', () => {
        expect(parseTsv('\t\tc')).toEqual([['', '', 'c']])
        expect(parseTsv('\n')).toEqual([['']])
        expect(parseTsv('')).toEqual([])
    })

    it('writes what it reads back', () => {
        const rows = [['a\tb', 'line 1\nline 2'], ['say "hi"', '']]

        expect(parseTsv(toTsv(rows))).toEqual(rows)
    })
})

describe('moveCell', () => {
    it('moves within the grid and stops at its edges', () => {
        expect(moveCell({row: 0, column: 0}, 'up', size)).toEqual({row: 0, column: 0})
        expect(moveCell({row: 0, column: 0}, 'down', size)).toEqual({row: 1, column: 0})
        expect(moveCell({row: 2, column: 3}, 'right', size)).toEqual({row: 2, column: 3})
        expect(moveCell({row: 1, column: 2}, 'row-start', size)).toEqual({row: 1, column: 0})
        expect(moveCell({row: 1, column: 2}, 'row-end', size)).toEqual({row: 1, column: 3})
        expect(moveCell({row: 1, column: 2}, 'column-end', size)).toEqual({row: 2, column: 2})
        expect(moveCell({row: 1, column: 2}, 'grid-start', size)).toEqual({row: 0, column: 0})
        expect(moveCell({row: 1, column: 2}, 'grid-end', size)).toEqual({row: 2, column: 3})
    })

    it('wraps tab to the next or previous row and leaves the grid at its ends', () => {
        expect(moveCell({row: 0, column: 3}, 'next', size)).toEqual({row: 1, column: 0})
        expect(moveCell({row: 1, column: 0}, 'previous', size)).toEqual({row: 0, column: 3})
        expect(moveCell({row: 2, column: 3}, 'next', size)).toBeNull()
        expect(moveCell({row: 0, column: 0}, 'previous', size)).toBeNull()
    })
})

describe('parseCellInput', () => {
    it('reads a number with a decimal comma and an empty number as null', () => {
        expect(parseCellInput(editor('number', {decimals: 2}), '1,5')).toEqual({valid: true, value: 1.5})
        expect(parseCellInput(editor('number'), ' ')).toEqual({valid: true, value: null})
        expect(parseCellInput(editor('number'), 'ten')).toEqual({valid: false, value: 'ten'})
    })

    it('matches a select option by value or by label', () => {
        const select = editor('select', {options: [{value: '1', label: 'Open'}, {value: '2', label: 'Done'}]})

        expect(parseCellInput(select, '2')).toEqual({valid: true, value: '2'})
        expect(parseCellInput(select, 'done')).toEqual({valid: true, value: '2'})
        expect(parseCellInput(select, 'Unknown')).toEqual({valid: false, value: 'Unknown'})
    })

    it('reads booleans in english and dutch', () => {
        expect(parseCellInput(editor('toggle'), 'TRUE')).toEqual({valid: true, value: true})
        expect(parseCellInput(editor('checkbox'), 'ja')).toEqual({valid: true, value: true})
        expect(parseCellInput(editor('checkbox'), 'nee')).toEqual({valid: true, value: false})
        expect(parseCellInput(editor('toggle'), 'maybe')).toEqual({valid: false, value: 'maybe'})
    })
})

describe('copyText', () => {
    it('copies an option label, a boolean word and the text of a read-only cell', () => {
        const select = editor('select', {options: [{value: '2', label: 'Done'}]})

        expect(copyText(select, '2', 'Done')).toBe('Done')
        expect(copyText(editor('toggle'), true, '')).toBe('TRUE')
        expect(copyText(null, null, '<strong>Tom &amp; Jerry</strong>')).toBe('Tom & Jerry')
        expect(copyText(null, null, 1, true)).toBe('TRUE')
    })
})

describe('editorAllowsEmpty', () => {
    it('refuses to empty a boolean or a required editor', () => {
        expect(editorAllowsEmpty(editor('text'))).toBe(true)
        expect(editorAllowsEmpty(editor('text', {nullable: false}))).toBe(false)
        expect(editorAllowsEmpty(editor('toggle'))).toBe(false)
    })
})
