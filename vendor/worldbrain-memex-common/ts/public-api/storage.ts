import {
    StorageModule,
    StorageModuleConfig,
} from '@worldbrain/storex-pattern-modules/ts'
import { UserReference } from '../web-interface/types/users'
import { STORAGE_VERSIONS } from '../web-interface/storage/versions'
import { PersonalApiKey, PersonalApiKeyReference } from './types'

export class PublicApiStorage extends StorageModule {
    getConfig(): StorageModuleConfig {
        return {
            collections: {
                personalApiKey: {
                    version: STORAGE_VERSIONS[18].date,
                    fields: {
                        createdWhen: { type: 'timestamp' },
                        secretHash: { type: 'string' },
                        label: { type: 'string', optional: true },
                    },
                    relationships: [{ childOf: 'user' }],
                    indices: [
                        // { field: { relationship: 'sharedList' }, pk: true },
                    ],
                    // groupBy: [{ key: 'user', subcollectionName: 'keys' }],
                },
            },
            operations: {
                createPersonalKey: {
                    operation: 'createObject',
                    collection: 'personalApiKey',
                },
                getPersonalKey: {
                    operation: 'findObject',
                    collection: 'personalApiKey',
                    args: {
                        id: '$id:pk',
                    },
                },
                listPersonalKeys: {
                    operation: 'findObjects',
                    collection: 'personalApiKey',
                    args: {
                        user: '$user:pk',
                    },
                },
                deletePersonalKey: {
                    operation: 'deleteObject',
                    collection: 'personalApiKey',
                    args: {
                        user: '$user:pk',
                        id: '$id:pk',
                    },
                },
            },
            accessRules: {
                ownership: {
                    // personalApiKey: {
                    //     field: 'user',
                    //     access: ['create', 'delete'],
                    // },
                },
            },
        }
    }

    async createPersonalKey(
        key: Omit<PersonalApiKey, 'id'>,
    ): Promise<{ object: PersonalApiKey }> {
        return this.operation('createPersonalKey', key)
    }

    async getPersonalKey(
        keyReference: PersonalApiKeyReference,
    ): Promise<PersonalApiKey | null> {
        return this.operation('getPersonalKey', { id: keyReference.id })
    }

    async getPersonalKeys(
        userReference: UserReference,
    ): Promise<PersonalApiKey[]> {
        return this.operation('listPersonalKeys', { user: userReference.id })
    }

    async deletePersonalKey(
        userReference: UserReference,
        keyReference: PersonalApiKeyReference,
    ) {
        return this.operation('deletePersonalKey', {
            user: userReference.id,
            id: keyReference.id,
        })
    }
}
