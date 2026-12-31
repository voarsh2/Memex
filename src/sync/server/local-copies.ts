import { AsyncMutex } from '@worldbrain/memex-common/ts/utils/async-mutex'
import type { PageVersionsBackground } from 'src/page-versions/background'
import {
    createPageVersionSettings,
    getRetention,
    retentionCutoff,
} from 'src/page-versions/settings'
import type { LocalPdfs } from 'src/pdf/background/local-pdfs'
import type { SupabasePersonalCloudBackend } from './backend'
import type { LostFile } from './local-preservation'

/**
 * What of the library's files is kept on this device: the archives of page
 * copies and the files of uploaded PDFs
 */
export function setupLocalCopies(deps: {
    /** Undefined until the background modules are set up */
    getPageVersions: () => PageVersionsBackground | undefined
    getPdfs: () => LocalPdfs
    getBackend: () => SupabasePersonalCloudBackend
    storage: typeof chrome.storage
    notify: (notification: { title: string; message: string }) => unknown
}) {
    const settings = createPageVersionSettings(deps.storage.local)
    // Or what one brings back, another could be removing
    const work = new AsyncMutex()
    let waiting: Promise<void> | undefined

    const reportUnavailable = ({ assetId, error }: LostFile) =>
        void deps.notify({
            title: 'Saved file unavailable',
            message: `${assetId}: ${error}`,
        })

    /** Fetches and removes files as the retention settings ask */
    const update = () =>
        // One which has not started yet will see whatever prompted this call
        (waiting ??= work.run(async () => {
            waiting = undefined
            const pageVersions = deps.getPageVersions()
            if (!pageVersions || (await deps.getBackend().otherAccount())) {
                return
            }
            await pageVersions.pullCopies({
                archiveSince: retentionCutoff(
                    await getRetention(settings, 'archiveRetention'),
                ),
            })
            await deps
                .getPdfs()
                .applyRetention(await getRetention(settings, 'pdfRetention'))
        }))

    deps.storage.onChanged.addListener((changes, area) => {
        if (
            area === 'local' &&
            (changes['pageVersions.pdfRetention'] ||
                changes['pageVersions.archiveRetention'])
        ) {
            void update()
        }
    })

    return {
        update,
        reportUnavailable,
        /** Brings everything here, then deletes what the server has */
        keepAll: (remove: () => Promise<void>) =>
            work.run(async () => {
                const pageVersions = deps.getPageVersions()
                if (!pageVersions) {
                    throw new Error('Memex is still starting: try again')
                }
                const backend = deps.getBackend()
                const media = await backend.files.ensureAllLocal()
                // Uploads are held until `remove` is done
                await pageVersions.keepServerCopies(async (copies) => {
                    if (await backend.otherAccount()) {
                        throw new Error(
                            'The sync account changed during preservation',
                        )
                    }
                    media.unavailable
                        .concat(copies.unavailable)
                        .forEach(reportUnavailable)
                    const failures = media.failures.concat(copies.failures)
                    if (failures.length) {
                        const reasons = failures
                            .map(({ assetId, error }) => `${assetId}: ${error}`)
                            .join('; ')
                        throw new Error(
                            `Could not preserve ${failures.length} file(s) locally: ${reasons}`,
                        )
                    }
                    await remove()
                })
            }),
    }
}
