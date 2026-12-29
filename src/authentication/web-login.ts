import { serverSync } from 'src/util/remote-functions-background'

/**
 * With a web app, it is the one place to sign up and in, as memex.social was,
 * and it passes the sign-in on to the extension. Null without one
 */
export async function getWebLoginUrl(): Promise<string | null> {
    const { server } = await serverSync.getServerSyncStatus()
    return server?.webUrl ? `${server.webUrl}/auth` : null
}
