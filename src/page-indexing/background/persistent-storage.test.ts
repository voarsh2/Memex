import { setupBackgroundIntegrationTest } from 'src/tests/background-integration-tests'
import PersistentPageStorage from './persistent-storage'
import { StoredContentType } from './types'

describe('saved page content', () => {
    it('is replaced when a page is saved again', async () => {
        const { persistentStorageManager } =
            await setupBackgroundIntegrationTest()
        const storage = new PersistentPageStorage({
            storageManager: persistentStorageManager,
        })
        const save = (content: string) =>
            storage.createOrUpdatePage({
                normalizedUrl: 'memex.test/page',
                storedContentType: StoredContentType.HtmlBody,
                content,
            })
        await save('<p>first</p>')
        await save('<p>second</p>')

        expect(
            await persistentStorageManager
                .collection('docContent')
                .findObjects({}),
        ).toEqual([expect.objectContaining({ content: '<p>second</p>' })])
    })
})

describe('original uploaded PDFs', () => {
    it('stores and retrieves a PDF by upload ID', async () => {
        const { persistentStorageManager } =
            await setupBackgroundIntegrationTest()
        const storage = new PersistentPageStorage({
            storageManager: persistentStorageManager,
        })
        const content = new Blob(['%PDF-local'], {
            type: 'application/pdf',
        })

        const capturedAt = async () =>
            +(await storage.findPdfFile('upload-1'))!.capturedAt!
        const store = (at: number) =>
            storage.storePdfFile('upload-1', content, at)

        await store(123)
        expect((await storage.findPdfFile('upload-1'))!.content).toBeInstanceOf(
            Blob,
        )
        // Only an earlier date replaces the one held
        await store(456)
        expect(await capturedAt()).toBe(123)
        await store(100)
        expect(await capturedAt()).toBe(100)

        await storage.unloadPdfFile('upload-1')
        expect((await storage.findPdfFile('upload-1'))!.content).toBeNull()
        expect(await capturedAt()).toBe(100)

        await storage.removePdfFile('upload-1')
        expect(await storage.findPdfFile('upload-1')).toBeNull()
    })
})
