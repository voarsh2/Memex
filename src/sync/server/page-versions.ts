import type { PageVersionRemote } from 'src/page-versions/background'
import { ARCHIVE_FORMAT } from '@worldbrain/memex-common/ts/page-versions/types'
import type { SupabaseAuthService } from '@worldbrain/memex-common/ts/sync-server/auth'
import { mediaPath } from '@worldbrain/memex-common/ts/sync-server/client'
import { clean } from '@worldbrain/memex-common/ts/sync-server/records'

/** Page versions on the user's server: a row each, and the archive as a file */
export class SupabasePageVersions implements PageVersionRemote {
    constructor(
        private deps: {
            auth: SupabaseAuthService
            /** Another account's data is not sent until the user says so */
            isHeld?: () => Promise<boolean>
            // TODO(sync/account-transfer): define whether local page versions
            // migrate, remain local, or are discarded after an account switch.
            // Holding uploads alone does not resolve that ownership decision.
        },
    ) {}

    upload: PageVersionRemote['upload'] = async (version) => {
        const access = await this.deps.auth.getAccess()
        if (!access || !version.archive || (await this.deps.isHeld?.())) {
            return false
        }
        const path = await mediaPath(access.userId, 'archive', version.id)
        await access.client.upload(
            access.token,
            path,
            version.archive,
            'application/gzip',
        )
        await access.client.addPageVersion(access.token, {
            id: version.id,
            page_url: version.normalizedUrl,
            text_hash: version.textHash,
            captured_at: new Date(version.capturedAt).toISOString(),
            title: clean(version.title),
            text: clean(version.text),
            archive_path: path,
            archive_format: ARCHIVE_FORMAT,
            archive_bytes: version.archive.size,
        })
        return true
    }

    list: PageVersionRemote['list'] = async (normalizedUrl) => {
        const access = await this.deps.auth.getAccess()
        if (!access) {
            return null
        }
        const rows = await access.client.pageVersionsOf(
            access.token,
            normalizedUrl,
        )
        return rows.map((row) => ({
            id: row.id,
            capturedAt: Date.parse(row.captured_at),
        }))
    }

    texts: PageVersionRemote['texts'] = async (normalizedUrl) => {
        const access = await this.deps.auth.getAccess()
        return access
            ? access.client.pageVersionTexts(access.token, normalizedUrl)
            : []
    }

    /** False when signed out, or signed in to an account not yet agreed to */
    remove: PageVersionRemote['remove'] = async (id) => {
        const access = await this.deps.auth.getAccess()
        if (!access || (await this.deps.isHeld?.())) {
            return false
        }
        const { client, token } = access
        // TODO(sync/archives): make row/file deletion durable and retryable;
        // the row is removed before its Storage object, so a failed file
        // deletion can leave an orphan until reconciliation exists.
        const paths = await client.removePageVersion(token, id)
        if (paths.length) {
            await client.removeFiles(token, paths)
        }
        return true
    }

    download: PageVersionRemote['download'] = async (id) => {
        const access = await this.deps.auth.getAccess()
        if (!access) {
            return null
        }
        const { client, token } = access
        const path = await client.pageVersionArchivePath(token, id)
        return path ? client.download(token, path) : null
    }
}
