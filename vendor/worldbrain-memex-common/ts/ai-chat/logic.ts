import {
    ChatHistoryItem,
    ChatImage,
    MediaRange,
    MediaRanges,
    PromptData,
} from '../summarization/types'
import {
    AIChatEvent,
    AIChatDependencies,
    AIChatState,
    BulkSelectedChatItem,
    AIpowerupStatus,
} from './types'
import { UIEventHandler, UILogic } from 'ui-logic-core/ts'

import { PremiumPlans } from '../subscriptions/availablePowerups'
import { sleepPromise } from '../common-ui/utils/promises'
import { COUNTER_STORAGE_KEY } from '../subscriptions/constants'
import { convertLinksInAIResponse } from './utils'

type EventHandler<EventName extends keyof AIChatEvent> = UIEventHandler<
    AIChatState,
    AIChatEvent,
    EventName
>

export default class AIChatLogic extends UILogic<AIChatState, AIChatEvent> {
    constructor(private dependencies: AIChatDependencies) {
        super()
    }

    init: EventHandler<'init'> = async () => {
        // this.getInitialState()
    }

    getInitialState(): AIChatState {
        const thisPageUrl = window.location.href

        let shouldDefaultLocalFetch =
            this.dependencies.aiChatStateExternal.fetchLocalSetting ?? true

        if (
            thisPageUrl.includes('/pdfjs/viewer.html?') ||
            thisPageUrl.includes('.twitter.com/') ||
            thisPageUrl.includes('.x.com/') ||
            thisPageUrl.includes('https://twitter.com/') ||
            thisPageUrl.includes('https://x.com/')
        ) {
            shouldDefaultLocalFetch = true
        }

        const selectedModel =
            this.dependencies.aiChatStateExternal?.selectedModel ??
            'gpt-4o-mini'

        return {
            loadState: this.dependencies.aiChatStateExternal.loadState, // this.props.loadState
            selectedModel: selectedModel,
            editorContent: this.dependencies.aiChatStateExternal.editorContent, // this.props.aiQueryEditorState
            chatHistory: this.dependencies.aiChatStateExternal.chatHistory, // this.props.AIChatHistoryState
            currentChatId: this.dependencies.aiChatStateExternal.currentChatId, // this.props.currentChatId
            currentAIresponse: this.dependencies.currentAIResponse, // this.props.currentAIResponse
            modelSelectorOpen: false,
            shouldShow: true,
            showTooltip: false,
            openAIKey: '',
            showSaveButton: false,
            checkKeyValidLoadState: 'pristine',
            keyChanged: false,
            hasKey: this.dependencies.hasKey,
            bulkSelectedIDs: null,
            showAddContextModal: false,
            isLocalFetchEnabled: shouldDefaultLocalFetch ?? true,
            billingPeriod: 'monthly',
            showPowerUpOverlay: false,
            availablePowerups: null,
            selectedText: '',
            showLastActionBar: true,
        }
    }

    updateAIModel: EventHandler<'updateAIModel'> = async ({ event }) => {
        this.emitMutation({
            selectedModel: {
                $set: event,
            },
        })
    }

    openPowerUpOverlay: EventHandler<'openPowerUpOverlay'> = async ({
        previousState,
    }) => {
        this.emitMutation({
            showPowerUpOverlay: { $set: !previousState.showPowerUpOverlay },
        })
    }
    selectGPT4: EventHandler<'selectGPT4'> = async ({ previousState }) => {
        const hasKey = previousState.hasKey ?? this.dependencies.hasKey
        if (!hasKey) {
            this.emitMutation({
                promptAddingKey: { $set: true },
            })
            await sleepPromise(3000)
            this.emitMutation({
                promptAddingKey: { $set: false },
            })
        } else {
            this.dependencies.setAIModel('gpt-4o')
            this.emitMutation({
                promptAddingKey: { $set: false },
                modelSelectorOpen: { $set: false },
            })
        }
    }

    processCheckoutOpen: EventHandler<'processCheckoutOpen'> = async ({
        event,
        previousState,
    }) => {
        const upgradePlan = event as PremiumPlans
        this.dependencies.createCheckOutLink(
            previousState.billingPeriod,
            [upgradePlan],
            false,
        )
    }
    checkSubscriptionStatus: EventHandler<'checkSubscriptionStatus'> = async ({
        event,
        previousState,
    }) => {
        const result =
            await this.dependencies.browserAPIs.storage.local.get(
                COUNTER_STORAGE_KEY,
            )

        const resultValues = result[COUNTER_STORAGE_KEY]

        const isInTrial = this.dependencies.isTrial

        let status: AIpowerupStatus = 'free'
        if (isInTrial) {
            status = 'trial'
        }

        if (
            resultValues.pU.AIpowerup ||
            resultValues.pU.AIpowerupOwnKey ||
            resultValues.pU.lifetime ||
            resultValues.pU.Unlimited
        ) {
            status = 'pro'
        }

        this.emitMutation({
            AIpowerupStatus: { $set: status },
            loadState: { $set: 'success' },
        })

        // if (counterStatus > DEFAULT_POWERUP_LIMITS.AIpowerup && !isInTrial) {
        //     status = 'needsUpgrade'
        // }
        // const counterStatus = resultValues?.cQ ?? 0
        // if (resultValues.pU.AIpowerupOwnKey) {
        //     status = 'ownKey'
        // }
        // let leftOverAIsessions = Math.max(
        //     0,
        //     DEFAULT_POWERUP_LIMITS.AIpowerup - counterStatus,
        // )

        // if (resultValues.pU.AIpowerup) {
        //     leftOverAIsessions = null
        // }

        // if (
        //     resultValues.pU.AIpowerupOwnKey &&
        //     previousState.selectedModel !== 'gpt-4o-mini'
        // ) {
        //     leftOverAIsessions = null
        // }
    }

    setHasKey: EventHandler<'setHasKey'> = async ({ event }) => {
        this.emitMutation({
            hasKey: {
                $set: event,
            },
        })
    }

    toggleModelSelector: EventHandler<'toggleModelSelector'> = async ({
        event,
        previousState,
    }) => {
        this.emitMutation({
            modelSelectorOpen: { $set: !previousState.modelSelectorOpen },
        })
    }
    toggleShowAddContextModal: EventHandler<'toggleModelSelector'> = async ({
        event,
        previousState,
    }) => {
        this.emitMutation({
            showAddContextModal: { $set: !previousState.showAddContextModal },
        })
    }
    toggleLocalFetchSetting: EventHandler<'toggleLocalFetchSetting'> = async ({
        event,
        previousState,
    }) => {
        this.emitMutation({
            isLocalFetchEnabled: { $set: !previousState.isLocalFetchEnabled },
        })
    }

    updateEditorStateForMessage: EventHandler<'updateEditorStateForMessage'> =
        async ({ event }) => {
            const newContent = event.externallyUpdated || event.editorHTML

            this.emitMutation({ editorContent: { $set: newContent } })
            this.dependencies.updateEditorContentState(newContent)
        }
    updateCurrentAIResponse: EventHandler<'updateCurrentAIResponse'> = async ({
        event,
    }) => {
        this.emitMutation({
            currentAIresponse: { $set: event.currentAIresponse },
        })
    }
    showLastActionBar: EventHandler<'showLastActionBar'> = async ({
        event,
    }) => {
        this.emitMutation({
            showLastActionBar: { $set: event },
        })
    }

    updateSelectedText: EventHandler<'updateSelectedText'> = async ({
        event,
        previousState,
    }) => {
        this.emitMutation({
            selectedText: { $set: event.selectedText },
        })
    }
    bulkSelectItem: EventHandler<'bulkSelectItem'> = async ({
        event,
        previousState,
    }) => {
        const existingSelected = previousState.bulkSelectedIDs ?? []
        const newSelected = event.selected

        let newSelectedSet
        if (existingSelected.includes(newSelected)) {
            newSelectedSet = existingSelected.filter(
                (item) => item !== newSelected,
            )
        } else {
            newSelectedSet = [newSelected, ...existingSelected]
        }

        this.emitMutation({
            bulkSelectedIDs: { $set: newSelectedSet },
        })
    }
    bulkSaveAsNewNote: EventHandler<'bulkSaveAsNewNote'> = async ({
        event,
        previousState,
    }) => {
        let newNoteText = ''

        if (event.selectedText?.length > 0) {
            newNoteText += event.selectedText + '\n'
        } else {
            const existingSelected: (number | string)[] =
                previousState.bulkSelectedIDs

            existingSelected?.sort((a, b) => {
                if (typeof a === 'number' && typeof b === 'number') {
                    return a - b
                } else if (typeof a === 'string' && typeof b === 'string') {
                    return a.localeCompare(b)
                } else if (typeof a === 'number') {
                    return -1
                } else {
                    return 1
                }
            })
            for (let item of existingSelected) {
                if (item === 'lastMessage') {
                    newNoteText += previousState.currentAIresponse + '\n'
                } else {
                    const message =
                        previousState.chatHistory[item].message
                            .originalFullMessage

                    const role = previousState.chatHistory[item].role

                    let messageToAdd =
                        role === 'user'
                            ? '**' +
                              previousState.chatHistory[item].message
                                  .userPrompt +
                              '**'
                            : message
                    newNoteText += messageToAdd + '\n' + '\n'
                }
            }
        }
        this.dependencies.createNewNoteFromAISummary(newNoteText)
    }

    showExecuteButtonOnUpdatedMessage: EventHandler<'showExecuteButtonOnUpdatedMessage'> =
        async ({ event }) => {
            this.emitMutation({
                showExecuteButtonOnMessage: { $set: event },
            })
        }

    singleSaveAsNewNote: EventHandler<'singleSaveAsNewNote'> = async ({
        event,
    }) => {
        this.dependencies.createNewNoteFromAISummary(event.text)
    }
    copyToClipboard: EventHandler<'copyToClipboard'> = async ({ event }) => {
        try {
            await navigator.clipboard.writeText(event.text)
        } catch (err) {
            console.error('Failed to copy text: ', err)
        }
    }

    removeItemsFromChatHistory: EventHandler<'removeItemsFromChatHistory'> =
        async ({ event, previousState }) => {
            let chatHistory = previousState.chatHistory
            const positionsToRemove = event.ids

            // Special handling for 'lastMessage'
            if (positionsToRemove.includes('lastMessage')) {
                chatHistory.pop() // Remove the last item
                positionsToRemove.splice(
                    positionsToRemove.indexOf('lastMessage'),
                    1,
                ) // Remove 'lastMessage' from positionsToRemove
            }

            // Convert positions to numbers and sort in descending order to prevent indexing issues while removing
            const numericPositions = positionsToRemove
                .map(Number)
                .sort((a, b) => b - a)

            // Remove items based on their position in the array
            numericPositions.forEach((position) => {
                if (position >= 0 && position < chatHistory.length) {
                    chatHistory.splice(position, 1)
                }
            })

            this.emitMutation({
                chatHistory: { $set: chatHistory },
            })
            this.dependencies.updateAIChatHistoryState(chatHistory)
        }
    clearChatHistory: EventHandler<'clearChatHistory'> = async ({ event }) => {
        this.emitMutation({
            chatHistory: { $set: null },
            currentAIresponse: { $set: null },
        })
        this.dependencies.updateAIChatHistoryState(null)
    }

    sendOffUserPrompt: EventHandler<'sendOffUserPrompt'> = async ({
        event,
        previousState,
    }) => {
        let editorContent = previousState.editorContent
        const editorInstanceId = event.editorInstanceId ?? null
        const updateEditorContent = event.updateEditorContent ?? null
        if (editorInstanceId != null && updateEditorContent) {
            editorContent = updateEditorContent
        }

        // Processes it into a JSON object
        const parser = new DOMParser()
        const doc = parser.parseFromString(editorContent, 'text/html')

        // Extract all the URLs from the document

        const urls = []
        if (!previousState.isLocalFetchEnabled) {
            const urlElements = doc.querySelectorAll('page-context-insert')
            urlElements.forEach((element) => {
                urls.push(element.getAttribute('pageurl'))
                element.remove() // Removes the p tag from the document
            })
        }

        // Extract Image(s) ids
        const images: ChatImage[] = []
        const imagesToExtract = doc.querySelectorAll('img')
        const imageRemoteIds = Array.from(imagesToExtract).map((img) =>
            img.getAttribute('remoteid'),
        )
        imagesToExtract.forEach((img) => {
            images.push({
                remoteId: img.getAttribute('remoteid'),
                analyzedImageText: null,
            })
            // Removes the images from the document
            img.remove()
        })

        // Extract Spans with the class 'context-highlight', put them into an array, and remove them from the doc
        const highlights = []
        const highlightSpans = doc.querySelectorAll(
            '.selectedText-context-insert',
        )
        highlightSpans.forEach((span) => {
            const textContent = span.textContent
            highlights.push(textContent)
            span.remove() // Removes the span from the document
        })

        // Extract the local content if the user has selected to do so

        const isPagePDF =
            window.location.href &&
            window.location.href.includes('/pdfjs/viewer.html?')

        if (previousState.isLocalFetchEnabled || isPagePDF) {
            const localContent = await this.dependencies.getLocalContent()
            highlights.push(localContent)
        }

        // extract all mediaRanges from the editor
        let mediaRanges: MediaRanges = {
            url: null,
            ranges: [],
        }
        const mediaRangesSpans = doc.querySelectorAll(
            '.mediarange-context-insert',
        )
        mediaRangesSpans.forEach((span) => {
            let mediaRange: MediaRange = {
                from: null,
                to: null,
            }

            mediaRange.from = parseFloat(span.getAttribute('from'))
            mediaRange.to = parseFloat(span.getAttribute('to'))
            mediaRanges.url = span.getAttribute('url')
            mediaRanges.ranges.push(mediaRange)
            span.remove()
        })

        // Extract the remaining text content which is the user prompt
        const userPrompt = doc.body.innerText

        const newMessage: ChatHistoryItem = {
            role: 'user',
            message: {
                originalFullMessage: editorContent,
                userPrompt: userPrompt,
                urls: urls,
                mediaRanges: mediaRanges != null ? mediaRanges : null,
                images: images,
                selectedText: highlights,
            },
        }

        // construct the history to be processed cloud side:
        let chatHistory: ChatHistoryItem[] = previousState.chatHistory ?? []

        let messageOffset = 0
        // Add the previous AI response to the chat history if it exists
        if (
            previousState.currentAIresponse?.length > 0 &&
            editorInstanceId == null
        ) {
            chatHistory.push({
                role: 'assistant',
                message: {
                    originalFullMessage: convertLinksInAIResponse(
                        previousState.currentAIresponse,
                        true,
                    ),
                    userPrompt: null,
                    urls: null,
                    mediaRanges: null,
                    images: null,
                    selectedText: null,
                },
            })
            messageOffset += 1
        }

        // Remove all items from the chat history that are after the editorInstanceId
        if (editorInstanceId != null) {
            chatHistory.splice(editorInstanceId, 1, newMessage) // Replace item at the specified index
            chatHistory = chatHistory.slice(0, editorInstanceId + 1) // Remove all items after the specified index
        } else {
            chatHistory.push(newMessage)
        }

        // Generate a UUID for this chat if its the first message
        const promptData: PromptData = {
            chatId: previousState.currentChatId ?? crypto.randomUUID(),
            context: {
                requestHistory: chatHistory,
                originalFullMessage: editorContent,
                urls: urls ?? null,
                mediaRanges: mediaRanges != null ? mediaRanges : null,
                imageIds: imageRemoteIds ?? null,
                selectedText: highlights ?? null,
            },
            userPrompt: userPrompt ?? null,
            model: previousState.selectedModel ?? 'gpt-4o-mini',
        }

        this.emitMutation({
            // this is here to not change the UI state for the ai templates when the query does not execute bc of payment limits
            chatHistory: { $set: chatHistory },
            currentChatId: { $set: promptData.chatId },
        })

        this.dependencies.queryAIservice(promptData)
        this.dependencies.updateEditorContentState('')
        this.dependencies.updateAIChatHistoryState(chatHistory)
    }

    changeFetchLocalContent: EventHandler<'changeFetchLocalContent'> = async ({
        event,
        previousState,
    }) => {
        // TODO : this is a hack to stop users clicking on space pills before the followed lists have been loaded
        //  Because shit breaks down if they're not loaded and everything's too much of a mess to untangle right now.
        //  Should become much less of a problem once we load followed lists from local DB
        // if (previousState.followedListLoadState !== 'success') {
        //     return
        // }
        this.emitMutation({ isLocalFetchEnabled: { $set: event.shouldFetch } })
    }
}
