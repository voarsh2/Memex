import type Dexie from 'dexie'
import type { captureException } from 'src/util/raven'

/*
 * This exists as we had a suspicion that sometimes browsers would forcefully evict all extension data.
 * To in/validate that we put this flag and periodically check it to see if it's still there. In
 * the case of a full data eviction, it should be gone.
 *
 * The settings collection is part of the current DB schema and is available on a
 * fresh profile. Keep the sentinel under a reserved key so it cannot collide
 * with a user-facing setting.
 */

export const DB_DATA_LOSS_CHECK_ALARM_NAME = 'db-data-loss-check'
export const DB_DATA_LOSS_FLAG = {
    key: '@Memex-db-data-loss-check',
    value: true,
}

interface Params {
    db: Dexie
    captureException: typeof captureException
}

async function isDataLoss({ db }: Params): Promise<boolean> {
    const existing = await db
        .table('settings')
        .get(DB_DATA_LOSS_FLAG.key)
    return existing == null
}

export async function checkDataLoss(params: Params) {
    if (await isDataLoss(params)) {
        await params.captureException(
            new Error('OwnError: Data loss flag was not found in DB'),
        )
    }
}

export async function ensureDataLossFlagSet(params: Params) {
    if (await isDataLoss(params)) {
        await params.db.table('settings').add(DB_DATA_LOSS_FLAG)
    }
}
