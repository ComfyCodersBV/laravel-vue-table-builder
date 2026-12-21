export type DraggedRowKey = string | number

export const TABLE_BUILDER_ROWS_MIME = 'application/x-table-builder-rows'

export function draggedRowKeys(
    key: DraggedRowKey,
    rowIsSelected: boolean,
    selectedKeys: Iterable<DraggedRowKey>,
): DraggedRowKey[] {
    if (!rowIsSelected) {
        return [key]
    }

    const keys = Array.from(selectedKeys)

    return keys.includes(key) ? keys : [key, ...keys]
}

export function carriesDraggedRows(dataTransfer: DataTransfer | null | undefined): boolean {
    return Array.from(dataTransfer?.types ?? []).includes(TABLE_BUILDER_ROWS_MIME)
}

export function readDraggedRowKeys(dataTransfer: DataTransfer | null | undefined): DraggedRowKey[] {
    const payload = dataTransfer?.getData(TABLE_BUILDER_ROWS_MIME)

    if (!payload) {
        return []
    }

    try {
        const keys: unknown = JSON.parse(payload)

        if (!Array.isArray(keys)) {
            return []
        }

        return keys.filter((key): key is DraggedRowKey => typeof key === 'string' || typeof key === 'number')
    } catch {
        return []
    }
}
