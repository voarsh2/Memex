import DOMPurify from 'dompurify'

const SAFE_PROTOCOLS = new Set(['http:', 'https:'])

/** Sanitize an archived document before putting it into an HTML preview. */
export function safeHtml(html: string, originalUrl: string): string {
    const sanitized = DOMPurify.sanitize(html, {
        FORBID_TAGS: ['base', 'embed', 'iframe', 'meta', 'object'],
        FORBID_ATTR: ['srcdoc'],
    })
    const doc = new DOMParser().parseFromString(sanitized, 'text/html')

    try {
        const baseUrl = new URL(originalUrl)
        if (SAFE_PROTOCOLS.has(baseUrl.protocol)) {
            const base = doc.createElement('base')
            base.href = baseUrl.href
            base.target = '_blank'
            doc.head.prepend(base)
        }
    } catch {
        // Never turn an invalid source URL into a base URL in the preview.
    }

    return doc.documentElement.outerHTML
}
