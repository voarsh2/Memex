import { mayOpen } from './address'
import { PageGrabber, sameTitle } from './grabber'
import type { TriedPages } from './grabber'

function setup(shown: (url: string) => { url: string; title: string } | null) {
    const tabs: string[] = []
    const read: string[] = []
    const closed: number[] = []
    const tried: TriedPages = {}
    const page = (name: string, text?: string) => ({
        url: `site.com/${name}`,
        fullUrl: `https://site.com/${name}`,
        fullTitle: `The ${name} page`,
        text,
    })
    const grabber = new PageGrabber({
        listPages: async () => [
            page('blank'),
            page('read', 'already here'),
            page('gone'),
            page('slow'),
            page('logout'),
        ],
        lastCopyAt: async (url) =>
            url === 'site.com/read' ? Date.now() : null,
        openTab: async (url) => tabs.push(url) - 1,
        waitForLoad: async (id) => shown(tabs[id]),
        closeTab: async (id) => closed.push(id),
        saveText: async (id) => read.push(tabs[id]),
        saveCopy: async () => true,
        mayCopy: async () => ({ first: true, again: true }),
        tried: {
            get: async () => tried,
            set: async () => {},
        },
    })
    return { grabber, tabs, read, closed }
}

const answer = (url: string) => {
    if (url.endsWith('slow')) {
        return null
    }
    const name = url.split('/').pop()
    return {
        url,
        title: name === 'gone' ? 'Not found' : `The ${name} page | Site`,
    }
}

describe('Reading saved pages again', () => {
    it('should read pages without text first, and only those still themselves', async () => {
        const { grabber, tabs, read, closed } = setup(answer)

        const counts = await grabber.run(3)

        expect(tabs).toEqual([
            'https://site.com/blank',
            'https://site.com/gone',
            'https://site.com/slow',
        ])
        expect(read).toEqual(['https://site.com/blank'])
        expect(closed.length).toBe(3)
        expect(counts).toEqual({
            opened: 3,
            text: 1,
            copies: 1,
            changed: 1,
            failed: 1,
        })
    })

    it('should not try a page again for a while', async () => {
        const { grabber, tabs } = setup(answer)

        await grabber.run(2)
        await grabber.run(10)
        await grabber.run(10)

        // The failed load is eligible for a retry; successful/changed pages
        // remain suppressed, and the third has a recent copy.
        expect(tabs.length).toBe(4)
        expect(tabs).not.toContain('https://site.com/read')
    })

    it('should leave a page which now asks to sign in', async () => {
        const { grabber, read } = setup(() => ({
            url: 'https://site.com/login',
            title: 'Sign in',
        }))

        const counts = await grabber.run(10)

        expect(read).toEqual([])
        expect(counts.changed).toBe(3)
    })

    it('should read a page which has moved and kept its name', async () => {
        const { grabber, read } = setup((url) => ({
            url: url.replace('site.com', 'new.site.com'),
            title: answer(url)?.title ?? 'Sign in',
        }))

        await grabber.run(10)

        expect(read).toContain('https://site.com/blank')
    })

    it('should not open addresses which could act, or are not public', () => {
        expect(mayOpen('https://site.com/article')).toBe(true)
        for (const url of [
            'https://site.com/account/logout',
            'https://site.com/x?token=1',
            'https://site.com/x?action=delete',
            'https://site.com/reset-password/abc',
            'https://site.com/users/sign_out',
            'http://192.168.1.1/admin',
            'http://localhost:3000/',
            'https://site.com/paper.pdf',
            'file:///c:/notes.html',
        ]) {
            expect(mayOpen(url)).toBe(false)
        }
    })

    it('should open addresses which only mention such words', () => {
        for (const url of [
            'https://site.com/blog/authors/jane',
            'https://site.com/docs/authentication',
            'https://site.com/posts/how-to-reset-css',
        ]) {
            expect(mayOpen(url)).toBe(true)
        }
    })

    it('should compare titles loosely', () => {
        expect(sameTitle('A guide - Site', 'A Guide | Site')).toBe(true)
        expect(sameTitle('', 'Anything')).toBe(false)
        expect(sameTitle('Site: a long guide to it all', 'Site')).toBe(false)
        expect(sameTitle('A guide', 'Domain for sale')).toBe(false)
    })
})
