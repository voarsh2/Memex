import type { Root } from 'react-dom/client'

export interface InPageUIRootMount {
    rootElement: HTMLElement
    shadowRoot: ShadowRoot
    root?: Root
}
