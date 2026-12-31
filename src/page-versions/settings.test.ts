import {
    retentionCutoff,
    createPageVersionSettings,
    getRetention,
} from './settings'

describe('page archive retention settings', () => {
    it('starts both types from the one setting there was, then apart', async () => {
        const stored: Record<string, unknown> = {
            'pageVersions.binaryRetention': { mode: 'recent', days: 7 },
        }
        const settings = createPageVersionSettings({
            get: async (key: string) => ({ [key]: stored[key] }),
            set: async (values: object) => Object.assign(stored, values),
        })
        await settings.set('pdfRetention', { mode: 'all' })

        expect(await getRetention(settings, 'pdfRetention')).toEqual({
            mode: 'all',
        })
        expect(await getRetention(settings, 'archiveRetention')).toEqual({
            mode: 'recent',
            days: 7,
        })
    })

    it('defaults to keeping every archive locally', () => {
        expect(retentionCutoff(undefined)).toBeUndefined()
    })

    it('turns a recent policy into a capture-date cutoff', () => {
        const now = Date.parse('2026-12-30T12:00:00Z')

        expect(retentionCutoff({ mode: 'recent', days: 30 }, now)).toEqual(
            new Date('2026-11-30T12:00:00Z'),
        )
    })
})
