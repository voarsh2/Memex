import type { PageVersionRemote } from 'src/page-versions/background'
import { ARCHIVE_FORMAT } from '@worldbrain/memex-common/ts/page-versions/types'
import type { SupabaseAuthService } from '@worldbrain/memex-common/ts/sync-server/auth'
import { mediaPath } from '@worldbrain/memex-common/ts/sync-server/client'
import { clean } from '@worldbrain/memex-common/ts/sync-server/records'

const fromRow = (row: {
    id: string
    page_url: string
    text_hash: string
    captured_at: string
    title: string
    text: string
    change_note?: string | null
    alert?: boolean | null
}) => ({
    id: row.id,
    normalizedUrl: row.page_url,
    textHash: row.text_hash,
    capturedAt: new Date(row.captured_at),
    title: row.title,
    text: row.text,
    ...(row.change_note && { changeNote: row.change_note }),
    ...(row.alert && { alert: true }),
})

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
            ...(version.changeNote && {
                change_note: clean(version.changeNote),
            }),
            ...(version.alert && { alert: true }),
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

    ids: PageVersionRemote['ids'] = async () => {
        const access = await this.deps.auth.getAccess()
        if (!access || (await this.deps.isHeld?.())) {
            return null
        }
        return access.client.pageVersionIds(access.token)
    }

    byId: PageVersionRemote['byId'] = async (ids) => {
        if (await this.deps.isHeld?.()) {
            return []
        }
        const { client, token } = await this.deps.auth.requireAccess()
        return (await client.pageVersionsById(token, ids)).map(fromRow)
    }

    deletedIds: PageVersionRemote['deletedIds'] = async (ids) => {
        if (await this.deps.isHeld?.()) {
            return []
        }
        const { client, token } = await this.deps.auth.requireAccess()
        return client.deletedPageVersionIds(token, ids)
    }

    listAll: PageVersionRemote['listAll'] = async () => {
        if (await this.deps.isHeld?.()) {
            return []
        }
        const { client, token } = await this.deps.auth.requireAccess()
        return (await client.allPageVersions(token)).map(fromRow)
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
        await client.removePageVersion(token, id)
        return true
    }

    download: PageVersionRemote['download'] = async (id) => {
        const access = await this.deps.auth.getAccess()
        if (!access || (await this.deps.isHeld?.())) {
            return null
        }
        const { client, token } = access
        const path = await client.pageVersionArchivePath(token, id)
        return path ? client.download(token, path) : null
    }
}
