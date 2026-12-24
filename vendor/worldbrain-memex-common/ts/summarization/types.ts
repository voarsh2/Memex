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

export type AImodels =
    | 'gpt-3'
    | 'gpt-4o'
    | 'gpt-4o-mini'
    | 'claude-3-haiku'
    | 'claude-3-sonnet'
export type AImodelCodeNames =
    | 'gpt-3.5-turbo'
    | 'gpt-4-turbo'
    | 'gpt-4o'
    | 'gpt-4o-mini'
    | 'claude-3-haiku-20240307'
    | 'claude-3-sonnet-20240229'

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
