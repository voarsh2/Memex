export interface Shortcut {
    enabled: boolean
    shortcut: string
    altName?: keyof AlternativeKeyboardShortcuts
}

export interface BaseKeyboardShortcuts {
    shortcutsEnabled?: boolean
    createAnnotation: Shortcut
    createHighlight: Shortcut
    toggleHighlights: Shortcut
    copyCurrentLink: Shortcut
    addToCollection: Shortcut
    sharePage: Shortcut
    createBookmark: Shortcut
    toggleSidebar: Shortcut
    openDashboard: Shortcut
    addComment: Shortcut
    addTag: Shortcut
    askAI: Shortcut
}

export interface AlternativeKeyboardShortcuts {
    createSharedAnnotationAndAddToCollection: Shortcut
    createSharedAnnotation: Shortcut
    createSharedHighlight: Shortcut
    openDashboardInNewTab: Shortcut
    instaSummarize: Shortcut
}

export type KeyboardShortcuts = BaseKeyboardShortcuts &
    AlternativeKeyboardShortcuts
