import { bindMethod } from 'src/util/functions'
import { makeRemotelyCallable, runInTab } from 'src/util/webextensionRPC'
import { InPageUIInterface } from './types'
import { InPageUIContentScriptRemoteInterface } from '../content_script/types'
import { whenTabReady } from 'src/content-scripts/background/tab-ready'
// import { getKeyboardShortcutsState } from 'src/in-page-ui/keyboard-shortcuts/content_script/detection'
import { OVERVIEW_URL } from 'src/constants'
import { checkStripePlan } from '@worldbrain/memex-common/ts/subscriptions/storage'

import { blobToDataURL } from 'src/util/blob-utils'

export const CONTEXT_MENU_ID_PREFIX = '@memexContextMenu:'
export const CONTEXT_MENU_HIGHLIGHT_ID =
    CONTEXT_MENU_ID_PREFIX + 'createHighlight'
export const CONTEXT_MENU_SAVE_IMAGE_ID = CONTEXT_MENU_ID_PREFIX + 'saveImage'
export const CONTEXT_MENU_ANALYSE_IMAGE_ID =
    CONTEXT_MENU_ID_PREFIX + 'analyseImage'

export interface Props {
    tabsAPI: typeof chrome.tabs
    contextMenuAPI: typeof chrome.contextMenus
    browserAPIs: typeof chrome
    fetch: typeof fetch
    /** Adds the content scripts to a tab which was open before we were */
    ensureContentScripts: (tabId: number) => Promise<void>
}

export class InPageUIBackground {
    remoteFunctions: InPageUIInterface<'provider'>
    private contextMenuSetupPromise?: Promise<void>
    private contextMenuClickListenerRegistered = false

    constructor(private options: Props) {
        this.remoteFunctions = {
            showSidebar: bindMethod(this, 'showSidebar'),
            openDashboard: bindMethod(this, 'openDashboard'),
            getCurrentTabURL: bindMethod(this, 'getCurrentTabURL'),
            checkStripePlan: bindMethod(this, 'checkStripePlan'),
            updateContextMenuEntries: bindMethod(
                this,
                'updateContextMenuEntries',
            ),
        }
    }

    setupRemoteFunctions() {
        makeRemotelyCallable(this.remoteFunctions)
        void this.setupContextMenuEntries()
    }

    private async getHighlightContextMenuTitle(): Promise<string> {
        // TODO mv3: figure out why BG Service Worker crashes when this fn's invoked (or find another way to get same shortcut data)
        // const {
        //     shortcutsEnabled,
        //     createHighlight,
        // } = await getKeyboardShortcutsState()
        const baseTitle = 'Highlight with Memex'
        return baseTitle

        // if (!createHighlight.shortcut.length) {
        //     return baseTitle
        // } else if (!shortcutsEnabled || !createHighlight.enabled) {
        //     return `${baseTitle} -- ${createHighlight.shortcut} (disabled)`
        // }

        // return `${baseTitle} (${createHighlight.shortcut})`
    }

    async setupContextMenuEntries() {
        // MV3 service workers restart while extension-owned context-menu
        // entries survive. Serialize setup and update existing entries before
        // creating only the entries that are actually missing.
        if (!this.contextMenuSetupPromise) {
            this.contextMenuSetupPromise =
                this.registerContextMenuEntries().catch((error) => {
                    // Permit a later startup/retry to recover from a transient
                    // browser API failure rather than retaining a rejected
                    // promise forever.
                    this.contextMenuSetupPromise = undefined
                    throw error
                })
        }
        return this.contextMenuSetupPromise
    }

    private async registerContextMenuEntries(): Promise<void> {
        const entries: chrome.contextMenus.CreateProperties[] = [
            {
                id: CONTEXT_MENU_HIGHLIGHT_ID,
                title: 'Highlight with Memex',
                contexts: ['selection'],
            },
            {
                id: CONTEXT_MENU_SAVE_IMAGE_ID,
                title: 'Save with Memex',
                contexts: ['image'],
            },
            {
                id: CONTEXT_MENU_ANALYSE_IMAGE_ID,
                title: 'Analyse with AI',
                contexts: ['image'],
            },
        ]

        for (const entry of entries) {
            await this.ensureContextMenuEntry(entry)
        }

        if (!this.contextMenuClickListenerRegistered) {
            this.options.contextMenuAPI.onClicked.addListener(
                async ({ menuItemId, srcUrl }, tab) => {
                    if (menuItemId === CONTEXT_MENU_HIGHLIGHT_ID) {
                        return this.createHighlightInTab(tab.id)
                    }
                    if (menuItemId === CONTEXT_MENU_SAVE_IMAGE_ID && srcUrl) {
                        const imageBlob = await this.options
                            .fetch(srcUrl)
                            .then((res) => res.blob())
                        const imageDataUrl = await blobToDataURL(imageBlob)
                        await this.saveImageAsNewNote(tab.id, imageDataUrl)
                    }
                    if (
                        menuItemId === CONTEXT_MENU_ANALYSE_IMAGE_ID &&
                        srcUrl
                    ) {
                        const imageBlob = await this.options
                            .fetch(srcUrl)
                            .then((res) => res.blob())
                        const imageDataUrl = await blobToDataURL(imageBlob)
                        await this.analyseImageAsWithAI(tab.id, imageDataUrl)
                    }
                },
            )
            this.contextMenuClickListenerRegistered = true
        }
    }

    private async updateContextMenuEntry(
        entry: chrome.contextMenus.CreateProperties,
    ): Promise<string | null> {
        // Chrome rejects `id` as an update property
        const { id, ...updates } = entry
        return await new Promise<string | null>((resolve) => {
            this.options.contextMenuAPI.update(id, updates, () => {
                const error = this.options.browserAPIs.runtime.lastError
                resolve(error?.message ?? null)
            })
        })
    }

    private async ensureContextMenuEntry(
        entry: chrome.contextMenus.CreateProperties,
    ): Promise<void> {
        const updateError = await this.updateContextMenuEntry(entry)
        if (!updateError) {
            return
        }

        await new Promise<void>((resolve, reject) => {
            this.options.contextMenuAPI.create(entry, () => {
                const error = this.options.browserAPIs.runtime.lastError
                if (!error) {
                    resolve()
                } else if (error.message.includes('duplicate id')) {
                    // A prior worker or startup path created it between the
                    // update and create calls. The desired entry now exists.
                    resolve()
                } else {
                    reject(new Error(error.message))
                }
            })
        })
    }

    async updateContextMenuEntries() {
        await this.setupContextMenuEntries()
        await this.options.contextMenuAPI.update(CONTEXT_MENU_HIGHLIGHT_ID, {
            title: await this.getHighlightContextMenuTitle(),
        })
    }

    async openDashboard() {
        await this.options.tabsAPI.create({ url: OVERVIEW_URL })
    }
    async checkStripePlan(email: string) {
        return await checkStripePlan(email, this.options.browserAPIs)
    }
    async getCurrentTabURL() {
        const tabs = await this.options.tabsAPI.query({
            active: true,
            currentWindow: true,
        })
        if (tabs.length > 0) {
            return tabs[0].url // This returns the URL of the current active tab
        }
        return null // Return null or an appropriate value if no active tab is found
    }

    async showSidebar() {
        const currentTab = (
            await this.options.tabsAPI.query({
                active: true,
                currentWindow: true,
            })
        )[0]
        await this.readyTab(currentTab.id)
        await runInTab<InPageUIContentScriptRemoteInterface>(
            currentTab.id,
        ).showSidebar()
    }

    /** Waits until a tab's content script can take requests */
    private async readyTab(tabId: number) {
        await this.options.ensureContentScripts(tabId)
        await whenTabReady(tabId)
    }

    private createHighlightInTab = async (tabId: number) => {
        await this.readyTab(tabId)
        return runInTab<InPageUIContentScriptRemoteInterface>(
            tabId,
        ).createHighlight(false, null)
    }

    private saveImageAsNewNote = async (tabId: number, imageData: string) => {
        await this.readyTab(tabId)
        return runInTab<InPageUIContentScriptRemoteInterface>(
            tabId,
        ).saveImageAsNewNote(imageData)
    }

    private analyseImageAsWithAI = async (tabId: number, imageData: string) => {
        await this.readyTab(tabId)
        return runInTab<InPageUIContentScriptRemoteInterface>(
            tabId,
        ).analyseImageAsWithAI(imageData)
    }
}
