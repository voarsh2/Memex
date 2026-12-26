export interface SummarizeURLRequest {
    originalUrl?: string
    textToProcess?: string
    queryPrompt?: string
    apiKey?: string
    preventInterruption?: boolean
    shortSummary?: boolean
    AImodel?: AImodels
    isContentSearch?: boolean
    promptData?: PromptData
}

/** Whatever the gateway or provider calls its models */
export type AImodels = string

export interface AIModelList {
    models: Array<{ id: string; name: string }>
    /** Used when none, or one no longer offered, is chosen */
    defaultModel?: string
    error?: string
}

export interface SummarizeTextRequest {
    textSnippet: string
    prompt: string
}
export interface SummarizeResult {
    summary: string
}

export interface SummarizeChunk {
    t: string
}

export type ThreadHistory = ThreadHistoryItem[]

export type ThreadHistoryItem = {
    role: 'user' | 'assistant' | 'system'
    content: (
        | { type: 'text'; text: string }
        | {
              type: 'image'
              source: {
                  type: 'base64'
                  media_type: 'image/png' | null
                  data: string
              }
          }
    )[]
}

export type PromptData = {
    chatId: string | null
    context: {
        requestHistory?: ChatHistoryItem[]
        originalFullMessage?: string
        urls?: string[]
        mediaRanges?: MediaRanges
        imageIds?: string[]
        selectedText?: string[]
    }
    userPrompt: string
    model: AImodels
}

export type ChatHistoryItem = {
    role: 'user' | 'assistant'
    message: {
        originalFullMessage: string
        userPrompt?: string
        urls?: ChatURL[]
        mediaRanges?: MediaRanges
        images?: ChatImage[]
        selectedText?: {
            selectedText?: string
        }[]
    }
}

export type ChatImage = {
    remoteId: string
    analyzedImageText: string
}

export type ChatURL = {
    url: string
    title?: string
    contentTextArray: {
        originalText: string
    }[]
}

export type ChatTextSelections = {
    selectedText: string
}
export type MediaRange = {
    from: number
    to: number
}
export type MediaRanges = {
    url?: string
    ranges: MediaRange[]
}

export type AIrequestMessage = {
    role: 'system' | 'user'
    content: []
}
