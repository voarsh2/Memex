/**
 * Between the sync engine's changes to local records and the server's rows.
 *
 * TODO(types/sync): remove the remaining Storex/Dexie `any` boundary once the
 * shared storage interfaces expose typed collections and tables.
 */
import type Dexie from 'dexie'
import type StorageManager from '@worldbrain/storex/ts'
import {
    PersonalCloudUpdate,
    PersonalCloudUpdatePush,
    PersonalCloudUpdateType,
} from '@worldbrain/memex-common/ts/personal-cloud/backend/types'
import {
    clean,
    contentKey,
    contentKeyFields,
    hasContentKey,
    isUploaded,
    primaryKey,
    uploadedRecord,
} from '@worldbrain/memex-common/ts/sync-server/records'
import type {
    PageText,
    ServerChange,
    ServerRecord,
} from '@worldbrain/memex-common/ts/sync-server/client'

export type UnsentChange = Omit<ServerChange, 'sequence'>

/** What a page's content can be stored as */
export const CONTENT_TYPES = ['htmlBody', 'pdfContent'] as const

export function fileUpdate(
    row: Pick<ServerRecord, 'key' | 'data'>,
): PersonalCloudUpdate {
    const [kind, id] = row.key
    const media = (field: string, type: 'text' | 'json' | 'binary') => ({
        [field]: { path: row.data.path, type },
    })
    if (kind === 'favIcon') {
        return {
            type: PersonalCloudUpdateType.Overwrite,
            collection: 'favIcons',
            object: {},
            where: { hostname: id },
            media: media('favIcon', 'binary'),
        }
    }
    return {
        type: PersonalCloudUpdateType.Overwrite,
        storage: 'persistent' as any,
        collection: 'docContent',
        object: {},
        where: { normalizedUrl: id, storedContentType: kind },
        media: media('content', kind === 'pdfContent' ? 'json' : 'text'),
    }
}

/**
 * Keys of counter-keyed records are remembered in the checkpoint table, as a
 * deleted record can no longer be read to make one
 */
export class RecordTranslator {
    constructor(
        private deps: {
            getStorageManager: () => StorageManager
            checkpoints: () => Dexie.Table
            now: () => number
        },
    ) {}

    private primaryKey(collection: string) {
        const { registry } = this.deps.getStorageManager()
        return primaryKey(registry, collection)
    }

    /** A server record as the change the engine applies, or null to ignore it */
    async toLocal(
        row: ServerRecord,
        texts: Map<string, string>,
    ): Promise<PersonalCloudUpdate | null> {
        const { collection } = row
        const storage = this.deps.getStorageManager()
        if (
            !storage.registry.collections[collection] ||
            !isUploaded(collection, row.key)
        ) {
            return null
        }
        const { fields: pkFields } = this.primaryKey(collection)

        if (!hasContentKey(collection)) {
            const values = pkFields.length > 1 ? row.key : [row.key]
            const where = Object.fromEntries(
                pkFields.map((field, i) => [field, values[i]]),
            )
            if (row.deleted) {
                return {
                    type: PersonalCloudUpdateType.Delete,
                    collection,
                    where,
                }
            }
            const object = { ...row.data }
            const text = collection === 'pages' && texts.get(row.key)
            if (text) {
                object.text = text
            }
            return {
                type: PersonalCloudUpdateType.Overwrite,
                collection,
                object,
                where,
            }
        }

        // Keyed locally by a counter, which differs from device to device
        const [firstField] = contentKeyFields(collection)
        const sameKey = JSON.stringify(row.key)
        const candidates = await storage
            .collection(collection)
            .findObjects<any>({ [firstField]: row.key[0] })
        const local = candidates.find(
            (object) =>
                JSON.stringify(contentKey(collection, object)) === sameKey,
        )
        if (row.deleted) {
            return local
                ? {
                      type: PersonalCloudUpdateType.Delete,
                      collection,
                      where: { id: local.id },
                  }
                : null
        }
        let id = local?.id
        if (id === undefined) {
            const table = (storage.backend as any).dexieInstance.table(
                collection,
            )
            id = ((await table.toCollection().primaryKeys()).pop() ?? 0) + 1
        }
        // Remembered, so that deleting it here can be sent
        await this.deps.checkpoints().put({
            consumer: `key:${collection}:${JSON.stringify(id)}`,
            cursor: 0,
            key: row.key,
        })
        return {
            type: PersonalCloudUpdateType.Overwrite,
            collection,
            object: { ...row.data, id },
            where: { id },
        }
    }

    /**
     * Turns updates into what the server stores. A deleted record can no longer
     * be read, so the content key sent for it is remembered locally.
     */
    async toServer(updates: PersonalCloudUpdatePush[]) {
        const changes: UnsentChange[] = []
        const texts: PageText[] = []
        const changedWhen = this.deps.now()

        for (const update of updates) {
            // Space tree moves and deletions are skipped: the engine also sends
            // the records they change (see captureListTreeWrite)
            if (
                update.type !== PersonalCloudUpdateType.Overwrite &&
                update.type !== PersonalCloudUpdateType.Delete
            ) {
                continue
            }
            const { collection } = update
            const isPut = update.type === PersonalCloudUpdateType.Overwrite
            const source =
                update.type === PersonalCloudUpdateType.Overwrite
                    ? update.object
                    : update.where
            const { fields, isCompound } = this.primaryKey(collection)
            const values = fields.map((field) => source[field])
            let key: any = clean(isCompound ? values : values[0])
            if (!isUploaded(collection, key)) {
                continue
            }
            if (hasContentKey(collection)) {
                const id = `key:${collection}:${JSON.stringify(key)}`
                if (isPut) {
                    key = contentKey(collection, source)
                    await this.deps.checkpoints().put({
                        consumer: id,
                        cursor: 0,
                        key,
                    })
                } else {
                    key = (await this.deps.checkpoints().get(id))?.key
                    if (key === undefined) {
                        continue // Never sent, so there is nothing to delete
                    }
                }
            }
            if (collection === 'pages' && isPut) {
                const text =
                    source.text ??
                    (
                        await this.deps
                            .getStorageManager()
                            .collection('pages')
                            .findObject<any>({ url: key })
                    )?.text
                if (text) {
                    texts.push({ url: key, text: clean(text) })
                }
            }
            changes.push({
                collection,
                key,
                operation: isPut ? 'put' : 'delete',
                value: isPut ? uploadedRecord(collection, source) : undefined,
                changedWhen,
            })
        }
        return { changes, texts }
    }
}
