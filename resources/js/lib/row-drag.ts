export type DraggedRowKey = string | number

export const TABLE_BUILDER_ROWS_MIME = 'application/x-table-builder-rows'

export function draggedRowKeys(
    key: DraggedRowKey,
    rowIsSelected: boolean,
    selectedKeys: Iterable<DraggedRowKey>,
    pageKeys: DraggedRowKey[],
): DraggedRowKey[] {
    if (!rowIsSelected) {
        return [key]
    }

    const selected = new Set(selectedKeys)

    selected.add(key)

    return pageKeys.filter((pageKey) => selected.has(pageKey))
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
