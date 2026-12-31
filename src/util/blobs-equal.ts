export async function blobsEqual(left: Blob, right: Blob) {
    if (left.size !== right.size) {
        return false
    }
    const [a, b] = await Promise.all(
        [left, right].map(
            async (blob) => new Uint8Array(await blob.arrayBuffer()),
        ),
    )
    return a.every((byte, i) => byte === b[i])
}
