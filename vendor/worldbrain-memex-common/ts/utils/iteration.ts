export function mapValues<T, U>(
    obj: { [K: string]: T },
    f: (value: T, key: string) => U,
) {
    return Object.fromEntries(
        Object.entries(obj).map(([key, value]) => [key, f(value, key)]),
    )
}

export function filterObject<T>(
    obj: { [key: string]: T },
    f: (value: T, key: string) => boolean,
) {
    return Object.fromEntries(
        Object.entries(obj).filter(([key, value]) => f(value, key)),
    )
}
