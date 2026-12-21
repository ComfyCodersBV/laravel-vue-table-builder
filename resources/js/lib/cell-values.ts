const FAILURE_TRANSLATIONS: Record<number, string> = {
    403: 'vue-table-builder::table.inline_edit.forbidden',
    404: 'vue-table-builder::table.inline_edit.not_found',
}

export function isTruthy(value: unknown): boolean {
    return value === true || value === 1 || value === '1'
}

export function asText(value: unknown): string {
    return value === null || value === undefined ? '' : String(value)
}

export function readCellValue(row: any, key: string): any {
    return key.split('.').reduce((object, segment) => object?.[segment], row)
}

export function failureTranslationKey(status: number): string {
    return FAILURE_TRANSLATIONS[status] ?? 'vue-table-builder::table.inline_edit.error'
}
