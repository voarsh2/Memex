import { normalizeUrl } from '@worldbrain/memex-common/ts/url-utils/normalize'
import { isUrlSupported } from 'src/page-indexing/utils'
import type { IndexPageArgs } from './types'

/**
 * The historical Storex Hub entrypoint exposed a local page-indexing
 * capability as well as a socket transport. The socket transport is not part
 * of the MV3 composition, but the page-indexing capability is retained and
 * delegates to the real Storex-backed background modules.
 */
export class StorexHubBackground {
    private listenersActivation?: Promise<void>
    private listenersRegistered = false
    private settingsListenerRegistered = false

    constructor(
        private readonly dependencies: {
            indexPage: (props: {
                fullUrl: string
                visitTime?: number
            }) => Promise<{ fullUrl: string }>
            addVisit: (visit: {
                normalizedUrl: string
                fullUrl: string
                time: number
            }) => Promise<void>
            indexPageStub: (props: {
                fullUrl: string
                visitTime?: number
            }) => Promise<void>
            addBookmark: (bookmark: {
                normalizedUrl: string
                fullUrl: string
                time: number
            }) => Promise<void>
            addTags: (params: {
                normalizedUrl: string
                fullUrl: string
                tags: string[]
            }) => Promise<void>
            addToLists: (params: {
                normalizedUrl: string
                fullUrl: string
                lists: number[]
            }) => Promise<void>
            browserAPIs: Pick<typeof chrome, 'tabs' | 'webNavigation'> & {
                storage: Pick<typeof chrome.storage, 'local' | 'onChanged'>
            }
        },
    ) {
        const lastRecordedByTab = new Map<number, string>()
        const pendingByTab = new Map<number, string>()
        const retry = async (operation: () => Promise<void>) => {
            let lastError: unknown
            for (let attempt = 0; attempt < 3; attempt++) {
                try {
                    await operation()
                    return
                } catch (error) {
                    lastError = error
                    if (attempt < 2) {
                        await new Promise((resolve) =>
                            setTimeout(resolve, 50 * 2 ** attempt),
                        )
                    }
                }
            }
            throw lastError
        }

        const recordVisit = async (tabId: number, url?: string) => {
            if (!url || !isUrlSupported({ fullUrl: url })) {
                return
            }

            const normalizedUrl = normalizeUrl(url)
            const key = `${tabId}:${normalizedUrl}`
            if (
                lastRecordedByTab.get(tabId) === key ||
                pendingByTab.get(tabId) === key
            ) {
                return
            }

            const time = Date.now()
            pendingByTab.set(tabId, key)
            try {
                await retry(() =>
                    dependencies.indexPageStub({
                        fullUrl: url,
                        visitTime: time,
                    }),
                )
                // Commit the dedupe key only after the visit is durably stored.
                lastRecordedByTab.set(tabId, key)
            } catch (error) {
                console.error('Failed to record navigation visit', error)
            } finally {
                if (pendingByTab.get(tabId) === key) {
                    pendingByTab.delete(tabId)
                }
            }
        }

        this.activateListeners = async () => {
            if (!this.listenersActivation) {
                this.listenersActivation = (async () => {
                    const stored =
                        await dependencies.browserAPIs.storage.local.get(
                            'should-index-visits',
                        )
                    if (stored['should-index-visits'] !== true) {
                        return
                    }

                    dependencies.browserAPIs.tabs.onUpdated.addListener(
                        (tabId, changeInfo, tab) => {
                            if (changeInfo.status === 'complete') {
                                void recordVisit(
                                    tabId,
                                    changeInfo.url ?? tab.url,
                                )
                            }
                        },
                    )
                    dependencies.browserAPIs.webNavigation.onHistoryStateUpdated.addListener(
                        ({ tabId, url }) => {
                            void recordVisit(tabId, url)
                        },
                    )
                    this.listenersRegistered = true
                })()
            }
            await this.listenersActivation
        }
    }

    private activateListeners: () => Promise<void> = async () => {}

    async setup() {
        await this.activateListeners()
        if (
            !this.settingsListenerRegistered &&
            this.dependencies.browserAPIs.storage.onChanged
        ) {
            this.dependencies.browserAPIs.storage.onChanged.addListener(
                (changes, areaName) => {
                    if (
                        areaName === 'local' &&
                        changes['should-index-visits']?.newValue === true &&
                        !this.listenersRegistered
                    ) {
                        this.listenersActivation = undefined
                        void this.activateListeners()
                    }
                },
            )
            this.settingsListenerRegistered = true
        }
    }

    async indexPage(args: Partial<IndexPageArgs>) {
        if (!args.url || typeof args.url !== 'string') {
            return { status: 'invalid-args' as const }
        }

        const fullUrl = args.url
        const normalizedUrl = normalizeUrl(fullUrl)
        const visitTime = args.visitTime ?? Date.now()

        try {
            // This is intentionally the normal page-indexing path. It keeps
            // StorexHub, tab indexing, and future central sync on one schema.
            await this.dependencies.indexPage({ fullUrl })
            // Keep explicit StorexHub indexing visits in the history. The
            // navigation listeners use indexPageStub instead, so they cannot
            // create a second visit through this path.
            await this.dependencies.addVisit({
                fullUrl,
                normalizedUrl,
                time: visitTime,
            })

            if (args.bookmark) {
                await this.dependencies.addBookmark({
                    fullUrl,
                    normalizedUrl,
                    time:
                        typeof args.bookmark === 'boolean'
                            ? Date.now()
                            : args.bookmark.creationTime,
                })
            }
            if (args.tags?.length) {
                await this.dependencies.addTags({
                    fullUrl,
                    normalizedUrl,
                    tags: args.tags,
                })
            }
            if (args.lists?.length) {
                await this.dependencies.addToLists({
                    fullUrl,
                    normalizedUrl,
                    lists: args.lists,
                })
            }

            return { status: 'success' as const, result: {} }
        } catch (error) {
            return {
                status: 'internal-error' as const,
                errorText:
                    error instanceof Error ? error.message : String(error),
            }
        }
    }
}
