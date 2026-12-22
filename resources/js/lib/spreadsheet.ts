import type {CellEditor} from '../types/table-builder'

export interface CellPosition {
    row: number
    column: number
}

export interface CellRange {
    top: number
    left: number
    bottom: number
    right: number
}

export interface GridSize {
    rows: number
    columns: number
}

export type CellMove =
    | 'up'
    | 'down'
    | 'left'
    | 'right'
    | 'next'
    | 'previous'
    | 'row-start'
    | 'row-end'
    | 'column-start'
    | 'column-end'
    | 'grid-start'
    | 'grid-end'

export type ParsedCellInput = {valid: true, value: unknown} | {valid: false, value: string}

const TRUE_WORDS = ['1', 'true', 'yes', 'y', 'on', 'x', 'ja', 'j', 'waar', '✓', '✔']
const FALSE_WORDS = ['', '0', 'false', 'no', 'n', 'off', 'nee', 'onwaar']

function clamp(value: number, max: number): number {
    return Math.min(Math.max(value, 0), Math.max(max, 0))
}

export function moveCell(position: CellPosition, move: CellMove, size: GridSize): CellPosition | null {
    const lastRow = size.rows - 1
    const lastColumn = size.columns - 1

    if (move === 'up') {
        return {row: clamp(position.row - 1, lastRow), column: position.column}
    }

    if (move === 'down') {
        return {row: clamp(position.row + 1, lastRow), column: position.column}
    }

    if (move === 'left') {
        return {row: position.row, column: clamp(position.column - 1, lastColumn)}
    }

    if (move === 'right') {
        return {row: position.row, column: clamp(position.column + 1, lastColumn)}
    }

    if (move === 'row-start') {
        return {row: position.row, column: 0}
    }

    if (move === 'row-end') {
        return {row: position.row, column: lastColumn}
    }

    if (move === 'column-start') {
        return {row: 0, column: position.column}
    }

    if (move === 'column-end') {
        return {row: lastRow, column: position.column}
    }

    if (move === 'grid-start') {
        return {row: 0, column: 0}
    }

    if (move === 'grid-end') {
        return {row: lastRow, column: lastColumn}
    }

    if (move === 'next') {
        if (position.column < lastColumn) {
            return {row: position.row, column: position.column + 1}
        }

        return position.row < lastRow ? {row: position.row + 1, column: 0} : null
    }

    if (position.column > 0) {
        return {row: position.row, column: position.column - 1}
    }

    return position.row > 0 ? {row: position.row - 1, column: lastColumn} : null
}

export function rangeBetween(anchor: CellPosition, extent: CellPosition): CellRange {
    return {
        top: Math.min(anchor.row, extent.row),
        left: Math.min(anchor.column, extent.column),
        bottom: Math.max(anchor.row, extent.row),
        right: Math.max(anchor.column, extent.column),
    }
}

export function rangeContains(range: CellRange, row: number, column: number): boolean {
    return row >= range.top && row <= range.bottom && column >= range.left && column <= range.right
}

export function rangeSize(range: CellRange): number {
    return (range.bottom - range.top + 1) * (range.right - range.left + 1)
}

export function parseTsv(text: string): string[][] {
    const rows: string[][] = []
    let row: string[] = []
    let cell = ''
    let quoted = false
    let index = 0

    const source = text.replace(/\r\n?/g, '\n')

    while (index < source.length) {
        const character = source[index]

        if (quoted) {
            if (character === '"' && source[index + 1] === '"') {
                cell += '"'
                index += 2

                continue
            }

            if (character === '"') {
                quoted = false
                index++

                continue
            }

            cell += character
            index++

            continue
        }

        if (character === '"' && cell === '') {
            quoted = true
            index++

            continue
        }

        if (character === '\t') {
            row.push(cell)
            cell = ''
            index++

            continue
        }

        if (character === '\n') {
            row.push(cell)
            rows.push(row)
            row = []
            cell = ''
            index++

            continue
        }

        cell += character
        index++
    }

    if (cell !== '' || row.length > 0) {
        row.push(cell)
        rows.push(row)
    }

    return rows
}

function quoteTsvCell(cell: string): string {
    if (!/[\t\n\r"]/.test(cell)) {
        return cell
    }

    return `"${cell.replace(/"/g, '""')}"`
}

export function toTsv(rows: string[][]): string {
    return rows.map((row) => row.map(quoteTsvCell).join('\t')).join('\n')
}

export function htmlToText(html: unknown): string {
    if (html === null || html === undefined) {
        return ''
    }

    const text = String(html)

    if (typeof DOMParser === 'undefined' || !/[<&]/.test(text)) {
        return text
    }

    return new DOMParser().parseFromString(text, 'text/html').body.textContent ?? ''
}

function isTruthy(value: unknown): boolean {
    return value === true || value === 1 || value === '1'
}

export function copyText(editor: CellEditor | null | undefined, value: unknown, display: unknown, boolean = false): string {
    if (editor && (editor.type === 'checkbox' || editor.type === 'toggle')) {
        return isTruthy(value) ? 'TRUE' : 'FALSE'
    }

    if (editor?.type === 'select') {
        if (value === null || value === undefined) {
            return ''
        }

        return editor.options.find((option) => option.value === String(value))?.label ?? String(value)
    }

    if (editor) {
        return value === null || value === undefined ? '' : String(value)
    }

    if (boolean) {
        return isTruthy(display) ? 'TRUE' : 'FALSE'
    }

    return htmlToText(display)
}

function parseNumber(text: string): ParsedCellInput {
    const trimmed = text.trim()

    if (trimmed === '') {
        return {valid: true, value: null}
    }

    const normalized = trimmed.includes(',') && !trimmed.includes('.') ? trimmed.replace(',', '.') : trimmed
    const number = Number(normalized)

    if (normalized === '' || Number.isNaN(number)) {
        return {valid: false, value: text}
    }

    return {valid: true, value: number}
}

function parseOption(editor: CellEditor, text: string): ParsedCellInput {
    const trimmed = text.trim()

    if (trimmed === '') {
        return {valid: true, value: null}
    }

    const byValue = editor.options.find((option) => option.value === trimmed)

    if (byValue) {
        return {valid: true, value: byValue.value}
    }

    const byLabel = editor.options.find((option) => option.label.toLowerCase() === trimmed.toLowerCase())

    return byLabel ? {valid: true, value: byLabel.value} : {valid: false, value: text}
}

function parseBoolean(text: string): ParsedCellInput {
    const word = text.trim().toLowerCase()

    if (TRUE_WORDS.includes(word)) {
        return {valid: true, value: true}
    }

    if (FALSE_WORDS.includes(word)) {
        return {valid: true, value: false}
    }

    return {valid: false, value: text}
}

export function parseCellInput(editor: CellEditor, text: string): ParsedCellInput {
    if (editor.type === 'number') {
        return parseNumber(text)
    }

    if (editor.type === 'select') {
        return parseOption(editor, text)
    }

    if (editor.type === 'checkbox' || editor.type === 'toggle') {
        return parseBoolean(text)
    }

    return {valid: true, value: text}
}

export function escapeHtml(text: string): string {
    return text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;')
}

export function optimisticDisplay(editor: CellEditor, value: unknown): string {
    if (value === null || value === undefined) {
        return ''
    }

    if (editor.type === 'select') {
        return escapeHtml(editor.options.find((option) => option.value === String(value))?.label ?? String(value))
    }

    if (editor.type === 'number' && editor.decimals > 0 && !Number.isNaN(Number(value))) {
        return Number(value).toFixed(editor.decimals)
    }

    return escapeHtml(String(value))
}

export function editorAllowsEmpty(editor: CellEditor): boolean {
    if (editor.type === 'checkbox' || editor.type === 'toggle') {
        return false
    }

    return editor.nullable !== false
}
