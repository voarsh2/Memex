import { RealtimeClient } from '@supabase/realtime-js'
import type { ServerAddress } from './client'

export interface LiveOptions {
    server: ServerAddress
    userId: string
    getToken: () => Promise<string | null>
    /** Something changed, possibly by this device's own doing */
    onChange: () => void
    /** Listening began, or began again, so changes may have been missed */
    onListening: () => void
    /** What is followed, or what is new for this person, changed */
    onFeedChange?: () => void
    /** A page copy was added */
    onCopiesChange?: () => void
}

/** Tells of changes as they reach the server. Returns a way to stop */
export type ListenForChanges = (options: LiveOptions) => () => void

export const listenForChanges: ListenForChanges = (options) => {
    const client = new RealtimeClient(
        `${options.server.url.replace(/^http/, 'ws')}/realtime/v1`,
        {
            params: { apikey: options.server.key },
            accessToken: options.getToken,
        },
    )
    let stopped = false
    const subscribe = () =>
        client
            .channel('records')
            .on(
                'postgres_changes',
                {
                    event: '*',
                    schema: 'public',
                    table: 'sync_state',
                    filter: `user_id=eq.${options.userId}`,
                },
                () => options.onChange(),
            )
            .on(
                'postgres_changes',
                {
                    event: '*',
                    schema: 'public',
                    table: 'feed_state',
                    filter: `user_id=eq.${options.userId}`,
                },
                () => options.onFeedChange?.(),
            )
            .on(
                'postgres_changes',
                {
                    event: '*',
                    schema: 'public',
                    table: 'page_versions',
                    filter: `user_id=eq.${options.userId}`,
                },
                () => options.onCopiesChange?.(),
            )
            .on(
                'postgres_changes',
                {
                    event: 'INSERT',
                    schema: 'public',
                    table: 'page_version_deletions',
                    filter: `user_id=eq.${options.userId}`,
                },
                () => options.onCopiesChange?.(),
            )
            // A refused subscription still says SUBSCRIBED; this says why
            .on('system', {}, (message: any) => {
                if (message.status === 'error') {
                    console.error('Not told of changes:', message.message)
                }
            })
            .subscribe((status) => {
                if (status === 'SUBSCRIBED') {
                    options.onListening()
                }
            })
    // The token must be in place first: without it the server takes this to be
    // nobody, and refuses
    client
        .setAuth()
        .then(() => !stopped && subscribe())
        .catch((err) => console.error('Not told of changes:', err))
    return () => {
        stopped = true
        client.removeAllChannels()
        client.disconnect()
    }
}
