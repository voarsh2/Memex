import BackgroundScript from '.'

describe('install timestamp', () => {
    async function run(stored?: number, legacy?: number) {
        const set = jest.fn()
        const deps = {
            localExtSettingStore: { get: async () => stored, set },
            storageAPI: {
                local: { get: async () => ({ extension_install_time: legacy }) },
            },
        }
        await BackgroundScript.prototype.ensureInstallTimestamp.call(
            { deps },
            1000,
        )
        return set.mock.calls
    }

    it('records one when the install event was missed', async () => {
        expect(await run()).toEqual([['installTimestamp', 1000]])
    })

    it('never moves an existing one', async () => {
        expect(await run(5)).toEqual([])
    })

    it('leaves a pre-3.0 install time to its migration', async () => {
        expect(await run(undefined, 5)).toEqual([])
    })
})

describe('install defaults', () => {
    async function run(stored: boolean | undefined, tagCount: number) {
        const tags = jest.fn()
        const pdf = jest.fn()
        const deps = {
            syncSettingsStore: {
                extension: { get: async () => stored, set: tags },
                pdfIntegration: { get: async () => stored, set: pdf },
            },
            storageManager: {
                collection: () => ({ countObjects: async () => tagCount }),
            },
        }
        await BackgroundScript.prototype.ensureInstallDefaults.call({ deps })
        return { tags: tags.mock.calls, pdf: pdf.mock.calls }
    }

    it('fills in what a missed install event left unset', async () => {
        expect(await run(undefined, 0)).toEqual({
            tags: [['areTagsMigratedToSpaces', true]],
            pdf: [['shouldAutoOpen', false]],
        })
    })

    it('keeps tags visible if there are any to migrate', async () => {
        expect((await run(undefined, 3)).tags).toEqual([])
    })

    it('never overrides a saved choice', async () => {
        expect(await run(false, 0)).toEqual({ tags: [], pdf: [] })
    })
})
