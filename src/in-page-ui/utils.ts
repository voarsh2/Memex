import type { Root } from 'react-dom/client'
import { createInPageUIRoot, destroyRootElement } from './dom'

export function createInPageUI(
    name: string,
    cssFile?: string,
    containerClassNames?: string[],
) {
    const mount = createInPageUIRoot({
        containerId: `memex-${name}-container`,
        rootId: `memex-${name}`,
        rootClassNames: [`memex-${name}`],
        containerClassNames,
        cssFile,
    })

    // retargetEvents(mount.shadowRoot)

    return mount
}

export function destroyInPageUI(name: string) {
    return destroyRootElement(`memex-${name}-container`)
}

export function unmountInPageUI(
    target: HTMLElement,
    shadowRoot?: ShadowRoot,
    root?: Root,
) {
    root?.unmount()
    if (shadowRoot && shadowRoot.contains(target)) {
        shadowRoot.removeChild(target)
    } else if (!shadowRoot && target.parentNode === document.body) {
        document.body.removeChild(target)
    }
}
