import { SupabaseAuthService } from '@worldbrain/memex-common/ts/sync-server/auth'
import type { ServerState } from '@worldbrain/memex-common/ts/sync-server/store'

function setup(published: { [address: string]: object }) {
    let state: ServerState = {}
    const auth = new SupabaseAuthService({
        store: {
            load: async () => state,
            update: async (change) => (state = change(state)),
        },
        fetch: (async (address: string) =>
            published[address]
                ? new Response(JSON.stringify(published[address]), {
                      headers: { 'content-type': 'application/json' },
                  })
                : // What a static server says of a file it lacks
                  new Response('<html>', {
                      headers: { 'content-type': 'text/html' },
                  })) as typeof fetch,
    })
    return { auth, server: () => state.server }
}

describe('setting the server by its web app', () => {
    const typed = { url: 'https://typed.example', key: 'typed-key' }

    it('takes the server and key the web app publishes', async () => {
        const { auth, server } = setup({
            'https://web.example/server.json': {
                url: 'https://db.example/',
                key: 'published-key',
            },
        })
        await auth.setServer({ ...typed, webUrl: 'https://web.example/' })
        expect(server()).toEqual({
            url: 'https://db.example',
            key: 'published-key',
            webUrl: 'https://web.example',
        })
    })

    it('keeps what was typed where nothing is published', async () => {
        const { auth, server } = setup({})
        await auth.setServer({ ...typed, webUrl: 'https://web.example' })
        expect(server()).toEqual({ ...typed, webUrl: 'https://web.example' })
    })

    it('asks for the server where there is neither', async () => {
        const { auth } = setup({})
        const empty = { url: '', key: '' }
        await expect(
            auth.setServer({ ...empty, webUrl: 'https://web.example' }),
        ).rejects.toThrow('gave no server details')
        await expect(auth.setServer(empty)).rejects.toThrow(
            'Enter your web app address',
        )
    })
})
