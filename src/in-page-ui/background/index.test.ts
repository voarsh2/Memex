import {
    CONTEXT_MENU_ANALYSE_IMAGE_ID,
    CONTEXT_MENU_HIGHLIGHT_ID,
    CONTEXT_MENU_SAVE_IMAGE_ID,
    InPageUIBackground,
} from './index'

jest.mock('src/util/webextensionRPC', () => ({
    bindMethod: (target: object, method: string) =>
        (...args: unknown[]) => (target as any)[method](...args),
    makeRemotelyCallable: jest.fn(),
    runInTab: jest.fn(),
}))

describe('InPageUIBackground context-menu registration', () => {
    it('serializes setup and updates existing entries without duplicate creates', async () => {
        const created: chrome.contextMenus.CreateProperties[] = []
        const listeners: Array<(info: any, tab: any) => unknown> = []
        const existingIds = new Set([
            CONTEXT_MENU_HIGHLIGHT_ID,
            CONTEXT_MENU_SAVE_IMAGE_ID,
        ])

        const contextMenus = {
            create: jest.fn(
                (
                    entry: chrome.contextMenus.CreateProperties,
                    callback: () => void,
                ) => {
                    created.push(entry)
                    callback()
                },
            ),
            update: jest.fn(
                (
                    id: string,
                    updates: chrome.contextMenus.UpdateProperties,
                    callback: () => void,
                ) => {
                    if ('id' in updates) {
                        throw new TypeError("Unexpected property: 'id'.")
                    }
                    if (!existingIds.has(id)) {
                        ;(globalThis as any).chrome.runtime.lastError = {
                            message: `No menu item with id '${id}'`,
                        }
                    }
                    callback()
                    ;(globalThis as any).chrome.runtime.lastError = undefined
                },
            ),
            onClicked: {
                addListener: jest.fn((listener) => listeners.push(listener)),
            },
        }
        const browserAPIs = {
            runtime: { lastError: undefined },
        } as any as typeof chrome
        ;(globalThis as any).chrome = browserAPIs

        const ui = new InPageUIBackground({
            tabsAPI: {} as typeof chrome.tabs,
            contextMenuAPI: contextMenus as any,
            browserAPIs,
            fetch: globalThis.fetch,
            ensureContentScripts: async () => {},
        })

        await Promise.all([
            ui.setupContextMenuEntries(),
            ui.setupContextMenuEntries(),
        ])

        expect(created.map(({ id }) => id)).toEqual([
            CONTEXT_MENU_ANALYSE_IMAGE_ID,
        ])
        expect(contextMenus.update).toHaveBeenCalledTimes(3)
        expect(contextMenus.create).toHaveBeenCalledTimes(1)
        expect(contextMenus.onClicked.addListener).toHaveBeenCalledTimes(1)
        expect(listeners).toHaveLength(1)
    })
})
