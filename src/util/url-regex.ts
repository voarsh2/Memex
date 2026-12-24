/**
 * Browser-safe URL matcher.
 *
 * The old `url-regex` package is CommonJS-only and leaves a runtime
 * `require("url-regex")` in extension chunks. Keep this small dependency
 * application-owned so MV3 service workers and extension pages never need
 * Node's `require`.
 */
export default function urlRegex(options: { exact?: boolean; strict?: boolean } = {}) {
    const protocol = `(?:(?:[a-z]+:)?//)${options.strict === false ? '?' : ''}`
    const auth = '(?:\\S+(?::\\S*)?@)?'
    const host = '(?:(?:[a-z\\u00a1-\\uffff0-9][-_]*)*[a-z\\u00a1-\\uffff0-9]+)'
    const domain = '(?:\\.(?:[a-z\\u00a1-\\uffff0-9]-*)*[a-z\\u00a1-\\uffff0-9]+)*'
    const tld = '(?:\\.[a-z\\u00a1-\\uffff]{2,})\\.?'
    const port = '(?::\\d{2,5})?'
    const path = '(?:[/?#][^\\s"]*)?'
    const source = `(?:${protocol}|www\\.)${auth}(?:localhost|${host}${domain}${tld})${port}${path}`
    return new RegExp(options.exact ? `(?:^${source}$)` : source, 'i')
}
