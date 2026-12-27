import type { ServerAddress } from '@worldbrain/memex-common/ts/sync-server/client'

/**
 * Which Supabase to show, from "server.json" beside the app. Without that file
 * the app runs on empty in-browser storage, for its example scenarios
 */
export async function loadServerAddress(): Promise<ServerAddress | null> {
    const response = await fetch('/server.json')
    // A static server may answer a missing file with the app's own page
    if (!response.headers.get('content-type')?.includes('json')) {
        return null
    }
    return response.json()
}
