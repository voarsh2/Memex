import {
    ChatEndpoint,
    ChatMessage,
    OPEN_AI_BASE_URL,
    SummarizationService,
} from '@worldbrain/memex-common/ts/summarization/index'
import { checkServerUrl } from '@worldbrain/memex-common/ts/sync-server/client'
import type { SyncSettingsStore } from 'src/sync-settings/util'
import { makeRemotelyCallable, RemoteFunction } from 'src/util/webextensionRPC'
import type { RemoteEventEmitter } from '../../util/webextensionRPC'
import { trackQueryAI } from '@worldbrain/memex-common/ts/analytics/events'
import { AnalyticsCoreInterface } from '@worldbrain/memex-common/ts/analytics/types'
import {
    AIModelList,
    AImodels,
    PromptData,
} from '@worldbrain/memex-common/ts/summarization/types'
import { SidebarTab } from 'src/sidebar/annotations-sidebar/containers/types'
import { buildChatMessages } from './messages'
import { fetchYoutubeFrames } from 'src/util/fetch-youtube-frames'
import { fetchYoutubeTranscript } from 'src/util/fetch-youtube-transcript'

/** The signed-in user's way to the AI function on their server */
export interface ServerAI {
    url: string
    headers: { [name: string]: string }
}

export interface SummarizationInterface<Role extends 'provider' | 'caller'> {
    startPageSummaryStream: RemoteFunction<
        Role,
        {
            outputLocation?: 'editor' | 'summaryContainer' | 'chapterSummary'
            chapterSummaryIndex?: number
            AImodel?: AImodels
            promptData?: PromptData
        }
    >
    isApiKeyValid: RemoteFunction<
        Role,
        {
            apiKey?: string
        },
        { isValid: boolean }
    >
    listModels: RemoteFunction<Role, void, AIModelList>
    setActiveSidebarTab: RemoteFunction<
        Role,
        {
            activeTab?: SidebarTab
        }
    >
}

export interface summarizePageBackgroundOptions {
    remoteEventEmitter: RemoteEventEmitter<'pageSummary'>
    browserAPIs: typeof chrome
    analyticsBG?: AnalyticsCoreInterface
    syncSettings: SyncSettingsStore<'openAI'>
    /** Null when signed out */
    getServerAI: () => Promise<ServerAI | null>
    getPageText: (
        url: string,
        tab?: { id?: number; url?: string },
    ) => Promise<string | null>
}

/** How long a model is given in the background, where local ones are slow */
const ASK_MS = 2 * 60 * 1000

export default class SummarizeBackground {
    remoteFunctions: SummarizationInterface<'provider'>

    private summarizationService = new SummarizationService()

    constructor(public options: summarizePageBackgroundOptions) {
        this.remoteFunctions = {
            startPageSummaryStream: this.startPageSummaryStream.bind(this),
            isApiKeyValid: this.isApiKeyValid.bind(this),
            listModels: this.listModels.bind(this),
            setActiveSidebarTab: this.setActiveSidebarTab.bind(this),
        }
    }

    setupRemoteFunctions() {
        makeRemotelyCallable(this.remoteFunctions, { insertExtraArg: true })
    }

    private async getOwnProvider() {
        const { openAI } = this.options.syncSettings
        const key = (await openAI.get('apiKey'))?.trim()
        const baseUrl = (await openAI.get('baseUrl'))?.trim()
        return {
            key,
            // The key is not sent unencrypted to another machine
            baseUrl: baseUrl ? checkServerUrl(baseUrl) : OPEN_AI_BASE_URL,
        }
    }

    /** With a key of their own, straight to that provider. Else their server */
    private async chooseRoute(): Promise<{
        endpoint: ChatEndpoint
        modelsUrl: string
    }> {
        const own = await this.getOwnProvider()
        if (own.key) {
            return {
                endpoint: {
                    url: `${own.baseUrl}/chat/completions`,
                    headers: { Authorization: `Bearer ${own.key}` },
                },
                modelsUrl: `${own.baseUrl}/models`,
            }
        }
        const server = await this.options.getServerAI()
        if (!server) {
            throw new Error(
                'Sign in to your server, or add an API key of your own',
            )
        }
        // The one address takes questions, and lists the models
        return { endpoint: server, modelsUrl: server.url }
    }

    /** A provider needs a name, where the server has a default */
    private async modelFor(
        { endpoint, modelsUrl }: { endpoint: ChatEndpoint; modelsUrl: string },
        chosen: string,
    ) {
        if (chosen || modelsUrl === endpoint.url) {
            return chosen
        }
        const { defaultModel } = await this.summarizationService.listModels(
            modelsUrl,
            endpoint.headers,
        )
        return defaultModel
    }

    /** One question to the model the user chose, for work in the background */
    ask = async (messages: ChatMessage[]): Promise<string> => {
        const route = await this.chooseRoute()
        const chosen =
            await this.options.syncSettings.openAI.get('selectedModel')
        const model = await this.modelFor(route, chosen)
        let reply = ''
        // Its own, as asking stops whatever it was asked before
        const service = new SummarizationService()
        // A reply which never ends would hold up whoever waits for it
        const timer = setTimeout(() => service.stop(), ASK_MS)
        try {
            for await (const { t } of service.queryAI(
                route.endpoint,
                model,
                messages,
            )) {
                reply += t
            }
        } finally {
            clearTimeout(timer)
        }
        return reply
    }

    listModels: SummarizationInterface<'provider'>['listModels'] = async () => {
        try {
            const { endpoint, modelsUrl } = await this.chooseRoute()
            return await this.summarizationService.listModels(
                modelsUrl,
                endpoint.headers,
            )
        } catch (err) {
            return { models: [], error: err.message }
        }
    }

    startPageSummaryStream: SummarizationInterface<'provider'>['startPageSummaryStream'] =
        async (
            { tab },
            { outputLocation, chapterSummaryIndex, AImodel, promptData },
        ) => {
            const isChapter = outputLocation === 'chapterSummary'
            // Chapters go beside the chat, and several may be asked for at once
            if (!isChapter) {
                this.options.remoteEventEmitter.emitToTab(
                    'startSummaryStream',
                    tab.id,
                )
            }

            if (this.options.analyticsBG) {
                try {
                    await trackQueryAI(this.options.analyticsBG)
                } catch (error) {
                    console.error(
                        `Error tracking space create event', ${error}`,
                    )
                }
            }

            const emit = (token: string) => {
                if (outputLocation === 'editor') {
                    this.options.remoteEventEmitter.emitToTab(
                        'newSummaryTokenEditor',
                        tab.id,
                        { token },
                    )
                } else if (outputLocation === 'chapterSummary') {
                    this.options.remoteEventEmitter.emitToTab(
                        'newChapterSummaryToken',
                        tab.id,
                        { token, chapterSummaryIndex },
                    )
                } else {
                    this.options.remoteEventEmitter.emitToTab(
                        'newSummaryToken',
                        tab.id,
                        { token },
                    )
                }
            }

            try {
                const route = await this.chooseRoute()
                const { endpoint } = route
                const model = await this.modelFor(
                    route,
                    AImodel || promptData.model,
                )
                const messages = await buildChatMessages(promptData, {
                    pageText: (url) => this.options.getPageText(url, tab),
                    transcript: fetchYoutubeTranscript,
                    frames: fetchYoutubeFrames,
                })
                const service = isChapter
                    ? new SummarizationService()
                    : this.summarizationService
                for await (const { t } of service.queryAI(
                    endpoint,
                    model,
                    messages,
                )) {
                    emit(t)
                }
            } catch (err) {
                emit(err.message)
            }
        }

    isApiKeyValid: SummarizationInterface<'provider'>['isApiKeyValid'] = async (
        { tab },
        { apiKey },
    ) => {
        const { baseUrl } = await this.getOwnProvider()
        const isValid = await this.summarizationService.isApiKeyValid(
            apiKey,
            baseUrl,
        )

        return { isValid }
    }

    setActiveSidebarTab: SummarizationInterface<'provider'>['setActiveSidebarTab'] =
        async ({ tab }, { activeTab }) => {
            this.options.remoteEventEmitter.emitToTab(
                'setActiveSidebarTab',
                tab.id,
                {
                    activeTab: activeTab,
                },
            )
        }
}
