/** A whole part of a path which acts, such as /logout or /reset-password */
const ACTION =
    /^(o?auth|log[-_]?out|sign[-_]?out|unsubscribe|delete|passwd|(reset|forgot)([-_]?password)?|password([-_]?reset)?)(\.[a-z]+)?$/i
/** A parameter which carries a secret, or says to act */
const PARAMETER =
    /^([a-z]+[-_])*(token|key|sig|signature|credential|session([-_]?id)?)$|^(apikey|passw(or)?d)$/i

/**
 * Opening a page runs it with the user's cookies, so addresses which could do
 * something by being opened, or only mean something on one network, are left
 */
export function mayOpen(fullUrl: string): boolean {
    return (
        isOrdinaryAddress(fullUrl) && !/\.pdf$/i.test(new URL(fullUrl).pathname)
    )
}

/** An address of the public web which carries no secret and does nothing */
export function isOrdinaryAddress(fullUrl: string): boolean {
    let url: URL
    try {
        url = new URL(fullUrl)
    } catch {
        return false
    }
    return (
        /^https?:$/.test(url.protocol) &&
        !url.port &&
        !url.username &&
        !url.password &&
        url.hostname.includes('.') &&
        !/^[\d.]+$|\.local$/.test(url.hostname) &&
        !url.pathname.split('/').some((part) => ACTION.test(part)) &&
        ![...url.searchParams].some(([name, value]) =>
            [name, value, ...(PARAMETER.test(name) ? ['auth'] : [])].some(
                (part) => ACTION.test(part),
            ),
        )
    )
}
