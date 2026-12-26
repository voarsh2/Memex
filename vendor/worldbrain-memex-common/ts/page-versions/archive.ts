/**
 * Works on captured trees without a DOM, so that it runs in the service worker
 * and, later, a web page showing the same archives.
 */
import { blobToDataUrl } from '../utils/blob-to-data-url'
import type { PageArchive } from './types'

const MAX_FILE_BYTES = 3 * 1024 * 1024
const MAX_TOTAL_BYTES = 25 * 1024 * 1024
const FETCH_MS = 20 * 1000
// DEF_HIGHLIGHT_CSS_CLASS, not imported so this stays free of the in-page UI
const HIGHLIGHT_CLASS = 'hypothesis-highlight'
const CSS_URL = /url\(\s*(["']?)(https?:[^"')]+)\1\s*\)/g

/** Takes out the elements Memex wraps highlighted text in, keeping the text */
export function removeHighlightMarks(node: any) {
    if (!node.childNodes) {
        return
    }
    node.childNodes = node.childNodes.flatMap((child: any) => {
        removeHighlightMarks(child)
        const classes = String(child.attributes?.class ?? '').split(' ')
        return classes.includes(HIGHLIGHT_CLASS) ? child.childNodes : [child]
    })
}

const isStylesheetLink = (node: any) =>
    node.tagName === 'link' &&
    /\bstylesheet\b/i.test(node.attributes?.rel ?? '')

/** Every place in the tree which holds CSS */
function cssAttributes(node: any): Array<[any, string]> {
    const found: Array<[any, string]> = []
    for (const name of ['_cssText', 'style']) {
        if (typeof node.attributes?.[name] === 'string') {
            found.push([node.attributes, name])
        }
    }
    if (node.type === 3 && node.isStyle) {
        found.push([node, 'textContent'])
    }
    return found
}

function walk(node: any, visit: (node: any) => void) {
    visit(node)
    node.childNodes?.forEach((child: any) => walk(child, visit))
}

/**
 * Fetches what the page links to for its looks. What can't be fetched, or is
 * too big, is left out: the text of the page is kept either way
 */
export async function collectAssets(
    tree: any,
    pageUrl: string,
    fetchFn: typeof fetch = (input, init) => fetch(input, init),
): Promise<PageArchive['assets']> {
    const assets: PageArchive['assets'] = {}
    const sheets = new Set<string>()
    const files = new Set<string>()
    const asked = new Set<string>()
    let total = 0

    const want = (set: Set<string>, url: unknown) => {
        if (typeof url === 'string' && /^https?:/.test(url)) {
            set.add(url)
        }
    }
    const wantFromCss = (css: string) => {
        for (const match of css.matchAll(CSS_URL)) {
            want(files, match[2])
        }
    }
    walk(tree, (node) => {
        if (isStylesheetLink(node) && !node.attributes._cssText) {
            want(sheets, node.attributes.href)
        }
        if (node.tagName === 'img') {
            want(files, node.attributes?.src)
        }
        cssAttributes(node).forEach(([holder, name]) =>
            wantFromCss(holder[name]),
        )
    })

    const get = async (url: string) => {
        if (asked.has(url) || total > MAX_TOTAL_BYTES) {
            return null
        }
        asked.add(url)
        try {
            const response = await fetchFn(url, {
                cache: 'force-cache',
                signal: AbortSignal.timeout(FETCH_MS),
            })
            if (!response.ok) {
                return null
            }
            const blob = await response.blob()
            if (blob.size > MAX_FILE_BYTES) {
                return null
            }
            total += blob.size
            return blob
        } catch {
            return null
        }
    }

    for (const url of sheets) {
        const blob = await get(url)
        if (!blob) {
            continue
        }
        // Addresses inside a stylesheet are relative to the stylesheet
        const css = (await blob.text()).replace(
            /url\(\s*(["']?)(?!data:|#)([^"')]+)\1\s*\)/g,
            (all, _, address) => {
                try {
                    return `url("${new URL(address, url).href}")`
                } catch {
                    return all
                }
            },
        )
        assets[url] = css
        wantFromCss(css)
    }
    await Promise.all(
        Array.from(files, async (url) => {
            const blob = await get(url)
            if (blob) {
                assets[url] = await blobToDataUrl(blob)
            }
        }),
    )
    return assets
}

/** The tree with its files put into it, ready to be shown with no network */
export function embedAssets({ tree, assets }: PageArchive) {
    const inCss = (css: string) =>
        css.replace(CSS_URL, (all, _, url) =>
            assets[url] ? `url("${assets[url]}")` : all,
        )
    const copy = structuredClone(tree)
    walk(copy, (node) => {
        // Never run, and their stand-in text shows where scripts are off
        node.childNodes = node.childNodes?.filter(
            (child: any) => child.tagName !== 'script',
        )
        if (isStylesheetLink(node)) {
            const href = node.attributes.href
            const css = node.attributes._cssText ?? assets[href] ?? ''
            node.tagName = 'style'
            node.attributes = { _cssText: css }
            node.childNodes = []
        }
        if (node.tagName === 'img') {
            const { attributes } = node
            attributes.src = assets[attributes.src] ?? attributes.src
            delete attributes.srcset
            delete attributes.loading
        }
        cssAttributes(node).forEach(([holder, name]) => {
            holder[name] = inCss(holder[name])
        })
    })
    return copy
}

const pipeThrough = (blob: Blob, stream: any) =>
    new Response(blob.stream().pipeThrough(stream))

export const packArchive = async (archive: PageArchive): Promise<Blob> =>
    pipeThrough(
        new Blob([JSON.stringify(archive)]),
        new CompressionStream('gzip'),
    ).blob()

export const unpackArchive = async (blob: Blob): Promise<PageArchive> =>
    pipeThrough(blob, new DecompressionStream('gzip')).json()
