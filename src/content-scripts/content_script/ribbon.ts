import { IGNORE_CLICK_OUTSIDE_CLASS } from '../constants'
import type { ContentScriptRegistry, RibbonScriptMain } from './types'
import { setupRibbonUI, destroyRibbonUI } from 'src/in-page-ui/ribbon/react'
import { createInPageUI, destroyInPageUI } from 'src/in-page-ui/utils'
import { setSidebarState, getSidebarState } from 'src/sidebar-overlay/utils'
import type { ShouldSetUpOptions } from 'src/in-page-ui/shared-state/types'

export const main: RibbonScriptMain = async (options) => {
    const cssFile = null
    let mount: ReturnType<typeof createInPageUI> | null = null
    const createMount = () => {
        if (!mount) {
            mount = createInPageUI('ribbon', cssFile, [
                IGNORE_CLICK_OUTSIDE_CLASS,
            ])
        }
    }
    createMount()
    let setupGeneration = 0

    options.inPageUI.events.on(
        'componentShouldSetUp',
        ({ component, options }) => {
            if (component === 'ribbon') {
                setUp(options)
            }
        },
    )
    options.inPageUI.events.on('componentShouldDestroy', ({ component }) => {
        if (component === 'ribbon') {
            destroy()
        }
    })

    const setUp = async (setUpOptions: ShouldSetUpOptions = {}) => {
        const generation = ++setupGeneration
        createMount()
        const currentTab = (await chrome.tabs?.getCurrent()) ?? {
            id: undefined,
            url: await options.getFullPageUrl(),
        }
        // The ribbon may have been removed while we were waiting
        if (generation !== setupGeneration || !mount) {
            return
        }
        setupRibbonUI(mount, {
            containerDependencies: {
                ...options,
                currentTab,
                getRootElement: () => mount.rootElement,
                setSidebarEnabled: setSidebarState,
                getSidebarEnabled: getSidebarState,
            },
            inPageUI: options.inPageUI,
            setUpOptions,
            analyticsBG: options.analyticsBG,
            events: options.events,
            browserAPIs: options.browserAPIs,
        })
    }

    const destroy = () => {
        if (!mount) {
            return
        }

        ++setupGeneration
        const currentMount = mount
        mount = null
        currentMount.root?.unmount()
        currentMount.root = undefined
        destroyRibbonUI(currentMount.rootElement, currentMount.shadowRoot)
        destroyInPageUI('ribbon')
    }
}

// Wait for registry
const waitForRegistry = () => {
    return new Promise((resolve, reject) => {
        if (globalThis['contentScriptRegistry']) {
            resolve(null)
            return
        }
        const startTime = Date.now()
        const interval = setInterval(() => {
            if (globalThis['contentScriptRegistry']) {
                clearInterval(interval)
                resolve(null)
            } else if (Date.now() - startTime > 5000) {
                clearInterval(interval)
                reject(new Error('Timeout waiting for contentScriptRegistry'))
            }
        }, 10)
    })
}

waitForRegistry()
    .then(() => {
        const registry = globalThis[
            'contentScriptRegistry'
        ] as ContentScriptRegistry
        registry.registerRibbonScript(main)
    })
    .catch((error) => {
        console.error('Failed to register ribbon script:', error)
    })
