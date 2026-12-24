import {
    StorageModule,
    AccessRules,
    OwnershipRules,
} from '@worldbrain/storex-pattern-modules/ts'

const MANUAL_COLLECTIONS = new Set([
    'dataUsageEntry',
    'personalUsageEntry',
    'personalReadwiseAction',
    'personalCloudError',
    'personalBlockInfo',
])

export function PERSONAL_CLOUD_STORAGE_ACCESS_RULES(
    collections: StorageModule['collections'],
): AccessRules {
    const ownership: OwnershipRules = {}
    for (const collectionName of Object.keys(collections)) {
        if (MANUAL_COLLECTIONS.has(collectionName)) {
            continue
        }

        ownership[collectionName] = {
            field: 'user',
            access:
                collectionName !== 'personalBlockStats'
                    ? 'full'
                    : ['read', 'list'],
        }
    }
    ownership['personalBlockInfo'] = {
        field: 'user',
        access: ['read'],
    }
    return { ownership }
}
