import type fetch from 'node-fetch'
import * as htmlparser2 from 'htmlparser2'
import type StorageManager from '@worldbrain/storex/ts'
import type { SharedListEntry, SharedPageInfo } from '../content-sharing/types'
import type {
    ChatEvent as _ChatEvent,
    ChatEventAction as _ChatEventAction,
} from '../chat-bots/types'
import type { AutoPk } from '../storage/types'
import {
    fetchTitleFromOpenGraphData,
    fetchTitleFromTwitterAPI,
} from '../opengraph/utils'

export class ChatEventActionProcessor<
    ChatEvent extends _ChatEvent<{}>,
    ChatEventAction extends _ChatEventAction<{}>,
> {
    constructor(
        private options: {
            fetch: typeof fetch
            openGraphIOAppId?: string
            storageManager: StorageManager
            environment?: 'staging' | 'production'
            chatEventCollection: 'discordEvent' | 'slackEvent'
            chatEventActionCollection: 'discordEventAction' | 'slackEventAction'
        },
    ) {}

    private fetchTitleFromOpenGraphData = async (
        originalPageUrl: string,
    ): Promise<string | null> => {
        if (!this.options.openGraphIOAppId) {
            return null
        }

        const tryFetch = async () => {
            try {
                return await fetchTitleFromOpenGraphData({
                    fetch: this.options.fetch,
                    appId: this.options.openGraphIOAppId,
                    originalPageUrl,
                })
            } catch (err) {
                console.error(err)
                return null
            }
        }

        for (let attempt = 0; attempt < 4; ++attempt) {
            const title = await tryFetch()
            if (title) {
                return title
            }
        }

        return null
    }

    async processChatEventAction(action: ChatEventAction): Promise<void> {
        const {
            storageManager,
            chatEventActionCollection,
            chatEventCollection,
        } = this.options

        // Cleanup the trigger action record
        await storageManager
            .collection(chatEventActionCollection)
            .deleteOneObject({ id: action.id })

        const chatEvent: ChatEvent = await storageManager
            .collection(chatEventCollection)
            .findObject({ id: action[chatEventCollection] })

        if (chatEvent == null || chatEvent.type !== 'link') {
            throw new Error(
                `Could not find associated ${chatEventCollection} data of type 'link' for given ${chatEventActionCollection}: ${chatEvent}`,
            )
        }

        const sharedListEntry: SharedListEntry & {
            id: AutoPk
            creator: AutoPk
        } = await storageManager.collection('sharedListEntry').findOneObject({
            sharedList: chatEvent.sharedList,
            normalizedUrl: chatEvent.normalizedPageUrl,
        })
        if (!sharedListEntry) {
            throw new Error(
                `Could not find associated sharedListEntry for given ${chatEventCollection}: ${chatEvent}`,
            )
        }

        const sharedPageInfo: SharedPageInfo & {
            id: AutoPk
        } = await storageManager.collection('sharedPageInfo').findObject({
            creator: sharedListEntry.creator,
            normalizedUrl: chatEvent.normalizedPageUrl,
        })

        // Skip processing this if the title is already different to the URL
        if (
            sharedListEntry.entryTitle?.length > 0 &&
            sharedListEntry.entryTitle !== chatEvent.normalizedPageUrl
        ) {
            return
        }

        let pageTitle: string | null = null

        const response = await this.options.fetch(sharedListEntry.originalUrl)
        if (response.ok) {
            pageTitle = extractTitleFromHTML(await response.text())
        }
        if (!pageTitle) {
            if (
                sharedListEntry.originalUrl.includes('://twitter.com/') ||
                sharedListEntry.originalUrl.includes('://www.x.com/')
            ) {
                pageTitle = await fetchTitleFromTwitterAPI(
                    sharedListEntry.originalUrl,
                    this.options.environment,
                    this.options.fetch,
                )
            } else {
                pageTitle = await this.fetchTitleFromOpenGraphData(
                    sharedListEntry.originalUrl,
                )
            }
        }

        if (
            pageTitle?.length > 0 &&
            pageTitle !== chatEvent.normalizedPageUrl
        ) {
            await storageManager
                .collection('sharedListEntry')
                .updateOneObject(
                    { id: sharedListEntry.id },
                    { entryTitle: pageTitle },
                )
            if (sharedPageInfo) {
                await storageManager
                    .collection('sharedPageInfo')
                    .updateOneObject(
                        { id: sharedPageInfo.id },
                        { fullTitle: pageTitle },
                    )
            }
        } else {
            throw new Error(
                `Could not get title from either HTML parsing of OpenGraph API: ${sharedListEntry.originalUrl}`,
            )
        }
    }
}

function extractTitleFromHTML(htmlString: string) {
    const titlePieces: string[] = []
    let title: string | null = null
    let inTitle = false
    let done = false
    const parser = new htmlparser2.Parser({
        onopentag: (name, attribs) => {
            if (!done) {
                if (name === 'title') {
                    inTitle = true
                }
                if (name === 'meta' && attribs?.['property'] === 'og:title') {
                    title = attribs['content']
                    done = true
                }
            }
        },
        ontext: (text) => {
            if (inTitle) {
                titlePieces.push(text)
            }
        },
        onclosetag: (name) => {
            if (inTitle && name === 'title') {
                inTitle = false
                title = titlePieces.join('')
                if (title.length) {
                    done = true
                }
            }
        },
    })
    const chunkSize = 200
    let startIndex = 0
    while (!done) {
        if (startIndex < htmlString.length) {
            parser.write(
                htmlString.substring(startIndex, startIndex + chunkSize),
            )
            startIndex += chunkSize
        } else {
            break
        }
    }
    parser.write(htmlString)
    parser.end()
    return title?.length ? title : null
}
