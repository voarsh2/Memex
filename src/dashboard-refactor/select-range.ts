/**
 * The IDs from the anchor to the target, within whichever group holds the
 * target. Only the target when the anchor is not in that group.
 */
export function selectRange(
    groups: string[][],
    anchor: string | null,
    target: string,
): string[] {
    const ids = groups.find((group) => group.includes(target))
    if (ids == null) {
        return []
    }

    const end = ids.indexOf(target)
    const anchorIndex = ids.indexOf(anchor)
    const start = anchorIndex === -1 ? end : anchorIndex
    return ids.slice(Math.min(start, end), Math.max(start, end) + 1)
}
