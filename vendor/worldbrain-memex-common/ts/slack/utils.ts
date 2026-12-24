export const parseSlackStrTimestamp = (ts: string): number => {
    const float = parseFloat(ts)
    return Math.floor(float * 1000)
}
