export interface ArrayDifferences<T> {
    added: T[]
    removed: T[]
}

export const areArrayContentsEqual = <T>(a: T[], b: T[]): boolean => {
    const aSet = new Set(a)
    const bSet = new Set(b)

    if (aSet.size !== bSet.size) {
        return false
    }

    for (const el of aSet) {
        if (!bSet.has(el)) {
            return false
        }
    }

    return true
}

export const calcArrayDifferences = <T>(
    prev: T[],
    next: T[],
): ArrayDifferences<T> => {
    const diffs: ArrayDifferences<T> = { added: [], removed: [] }
    const prevSet = new Set(prev)
    const nextSet = new Set(next)

    for (const el of prevSet) {
        if (!nextSet.has(el)) {
            diffs.removed.push(el)
        }
    }

    for (const el of nextSet) {
        if (!prevSet.has(el)) {
            diffs.added.push(el)
        }
    }

    return diffs
}
