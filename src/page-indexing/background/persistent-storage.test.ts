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
