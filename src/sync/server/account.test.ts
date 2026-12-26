import { accountKey } from './account'

describe('accountKey', () => {
    const access = (server: string, userId: string) =>
        ({
            client: { server: { url: server } },
            userId,
        }) as any

    it('keeps the server in the account identity', () => {
        expect(accountKey(access('https://one.example', 'same-user'))).not.toBe(
            accountKey(access('https://two.example', 'same-user')),
        )
    })

    it('is stable for the same server and user', () => {
        expect(accountKey(access('https://one.example', 'same-user'))).toBe(
            accountKey(access('https://one.example', 'same-user')),
        )
    })

    it('uses the server identity after URL normalization', () => {
        expect(accountKey(access('https://one.example/', 'same-user'))).toBe(
            accountKey(access('https://one.example', 'same-user')),
        )
    })
})
