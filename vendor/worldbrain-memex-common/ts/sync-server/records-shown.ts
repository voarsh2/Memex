/**
 * What the server holds, in the shapes which the screens read. Shared by the
 * extension and the web app
 */

export const userRef = (id: string) => ({
    type: 'user-reference' as const,
    id,
})
export const listRef = (id: string) => ({
    type: 'shared-list-reference' as const,
    id,
})
export const noteRef = (id: string) => ({
    type: 'shared-annotation-reference' as const,
    id,
})

export function shownListEntry(entry: {
    id: string
    listId: string
    creator: string
    normalizedUrl: string
    originalUrl: string
    title: string
    when: number
}) {
    return {
        reference: {
            type: 'shared-list-entry-reference' as const,
            id: entry.id,
        },
        creator: userRef(entry.creator),
        sharedList: listRef(entry.listId),
        normalizedUrl: entry.normalizedUrl,
        originalUrl: entry.originalUrl,
        entryTitle: entry.title,
        createdWhen: entry.when,
        updatedWhen: entry.when,
    }
}

/** That a note is on one of a list's pages */
export function shownNoteListEntry(entry: {
    id: string
    listId: string
    noteId: string
    creator: string
    normalizedPageUrl: string
    when: number
}) {
    return {
        reference: {
            type: 'shared-annotation-list-entry-reference' as const,
            id: entry.id,
        },
        creator: userRef(entry.creator),
        sharedList: listRef(entry.listId),
        sharedAnnotation: noteRef(entry.noteId),
        normalizedPageUrl: entry.normalizedPageUrl,
        createdWhen: entry.when,
        uploadedWhen: entry.when,
        updatedWhen: entry.when,
    }
}

export function shownNote(note: {
    normalizedPageUrl: string
    comment?: string | null
    body?: string | null
    selector?: object | null
    createdWhen: number
}) {
    return {
        normalizedPageUrl: note.normalizedPageUrl,
        comment: note.comment || undefined,
        body: note.body ?? undefined,
        selector: note.selector ? JSON.stringify(note.selector) : undefined,
        createdWhen: note.createdWhen,
        uploadedWhen: note.createdWhen,
        updatedWhen: note.createdWhen,
    }
}

export interface NoteReply {
    id: string
    noteId: string
    creator: string
    pageUrl: string
    content: string
    createdWhen: number
}

export const shownReply = (reply: NoteReply) => ({
    reference: {
        type: 'conversation-reply-reference' as const,
        id: reply.id,
    },
    previousReply: null,
    sharedAnnotation: noteRef(reply.noteId),
    userReference: userRef(reply.creator),
    reply: {
        createdWhen: reply.createdWhen,
        normalizedPageUrl: reply.pageUrl,
        content: reply.content,
    },
})

/** A conversation is only its replies here, so is named by its note */
export const threadRef = (noteId: string | number) => ({
    type: 'conversation-thread-reference' as const,
    id: noteId,
})

export const createdReply = (replyId: string, noteId: string | number) => ({
    reference: {
        type: 'conversation-reply-reference' as const,
        id: replyId,
    },
    threadReference: threadRef(noteId),
})
