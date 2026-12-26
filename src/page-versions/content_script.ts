import { createMirror, snapshot } from 'rrweb-snapshot'
import type { PageCapture } from './types'

/** Memex's own sidebar, ribbon and popovers are not part of the page */
const OWN_ELEMENTS = '[id^="memex-"], [id^="outerHost"]'

const LOAD_ID = crypto.randomUUID()
export const getPageLoadId = async () => LOAD_ID

/**
 * Takes the page as it looks now. Files it links to are added afterwards by
 * the background script, which may read them from any site.
 */
export async function capturePageSnapshot(): Promise<PageCapture> {
    const mirror = createMirror()
    const tree = snapshot(document, {
        mirror,
        inlineStylesheet: true,
        // Charts and the like are drawn, not written
        recordCanvas: true,
        // What someone typed into a form is not for keeping
        maskAllInputs: true,
        blockSelector: OWN_ELEMENTS,
    })
    addAdoptedStyles(tree, mirror)
    return {
        title: document.title,
        text: document.body?.innerText ?? '',
        tree: JSON.stringify(tree),
    }
}

/** Components often style their insides with sheets which are not elements */
function addAdoptedStyles(tree: any, mirror: ReturnType<typeof createMirror>) {
    const styles = new Map<number, string>()
    const visit = (root: Document | ShadowRoot) => {
        const sheets = root.adoptedStyleSheets ?? []
        const css = sheets
            .flatMap((sheet) => Array.from(sheet.cssRules, (r) => r.cssText))
            .join('\n')
        if (css) {
            const holder =
                root instanceof ShadowRoot ? root.host : document.head
            styles.set(mirror.getId(holder), css)
        }
        for (const element of root.querySelectorAll('*')) {
            if (element.shadowRoot && !element.matches(OWN_ELEMENTS)) {
                visit(element.shadowRoot)
            }
        }
    }
    visit(document)

    let nextId = -2
    const add = (node: any) => {
        node.childNodes?.forEach(add)
        const css = styles.get(node.id)
        if (css !== undefined) {
            node.childNodes.push({
                type: 2,
                tagName: 'style',
                attributes: { _cssText: css },
                childNodes: [],
                isShadow: !!node.isShadowHost,
                id: nextId--,
            })
        }
    }
    add(tree)
}
