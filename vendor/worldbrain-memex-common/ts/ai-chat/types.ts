import type { JSX } from 'react'
import { UIEvent, UISignal } from '../main-ui/classes/logic'
import { UITaskState } from '../main-ui/types'
import { ImageSupportInterface } from '../image-support/types'
import {
    AIModelList,
    AImodels,
    ChatHistoryItem,
    PromptData,
} from '../summarization/types'
import { YoutubePlayer } from '../services/youtube/types'

import {
    CustomerPowerUps,
    PremiumPlans,
} from '../subscriptions/availablePowerups'

export interface AIChatDependencies {
    getRootElement: () => HTMLElement
    imageSupport: ImageSupportInterface
    isTrial: boolean
    queryAIservice: (promptData: PromptData) => Promise<void>
    currentAIResponse: string
    omitLocalContentFeature?: boolean
    getLocalContent: () => Promise<string>
    aiChatStateExternal: AIChatState
    updateEditorContentState: (AIChatEditorState: string) => void
    updateAIChatHistoryState: (newState: ChatHistoryItem[]) => void
    sidebarEvents: any
    renderOptionsContainer: () => JSX.Element
    renderPromptTemplates: () => JSX.Element
    getYoutubePlayer?(): YoutubePlayer
    syncSettingsBG: any
    createNewNoteFromAISummary: (text: string) => void
    setAIModel: (model: AImodels) => void
    browserAPIs: any
    analyticsBG: any
    signupDate?: number
    hasKey?: boolean
    isKeyValid?: boolean
    checkIfKeyValid?: (apiKey: string) => void
    createCheckOutLink: (
        billingPeriod: 'monthly' | 'yearly',
        selectedPremiumPlans: PremiumPlans[],
        doNotOpen: boolean,
    ) => void
    openImageInPreview: (imageSource: string) => Promise<void>
    renderAIKeyEntry: () => JSX.Element
    listAIModels: () => Promise<AIModelList>
}

export interface AIChatState {
    loadState?: UITaskState
    selectedModel?: AImodels
    fetchLocalSetting?: boolean
    editorContent?: string
    chatHistory?: ChatHistoryItem[]
    currentChatId?: string
    currentAIresponse?: string
    bulkSelectedIDs?: (string | number)[]
    modelSelectorOpen?: boolean
    shouldShow?: boolean
    showTooltip?: boolean
    openAIKey?: string
    showSaveButton?: boolean
    checkKeyValidLoadState?: UITaskState
    keyChanged?: boolean
    hasKey?: boolean
    showAddContextModal?: boolean
    isLocalFetchEnabled?: boolean
    AIpowerupStatus?: AIpowerupStatus
    billingPeriod?: 'monthly' | 'yearly'
    showPowerUpOverlay?: boolean
    availablePowerups?: CustomerPowerUps
    selectedText?: string
    powerUpCounter?: number
    showLastActionBar?: boolean
    showExecuteButtonOnMessage?: number
}

export type AIChatEvent = UIEvent<{
    showExecuteButtonOnUpdatedMessage?: number
    changeFetchLocalContent: { shouldFetch: boolean }
    bulkSelectItem: { selected: number | string }
    bulkSaveAsNewNote: { selectedText: string }
    sendOffUserPrompt: {
        editorInstanceId?: number
        updateEditorContent?: string
    }
    singleSaveAsNewNote: { text: string }
    copyToClipboard: { text: string }
    updateEditorStateForMessage: {
        editorHTML?: string
        externallyUpdated?: string
    }
    updateSelectedText: { selectedText: string }
    updateCurrentAIResponse: { currentAIresponse: string }
    clearChatHistory: null
    removeItemsFromChatHistory: { ids: (string | number)[] }
    toggleModelSelector: null
    toggleLocalFetchSetting: null
    toggleShowAddContextModal: null
    setHasKey: boolean
    updateAIModel: AImodels
    checkSubscriptionStatus: null
    openPowerUpOverlay: null
    processCheckoutOpen: 'free' | 'trial' | 'ownKey' | 'pro' | 'needsUpgrade'
    showLastActionBar: boolean
}>

export type AIChatSignal = UISignal<{ type: 'nothing-yet' }>

export type AIpowerupStatus =
    | 'free'
    | 'trial'
    | 'ownKey'
    | 'pro'
    | 'needsUpgrade'

export type BulkSelectedChatItem = {
    id: string
}
