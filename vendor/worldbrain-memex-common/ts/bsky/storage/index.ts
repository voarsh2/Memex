import {
    StorageModule,
    StorageModuleConfig,
} from '@worldbrain/storex-pattern-modules/ts'
import { STORAGE_VERSIONS } from '../../web-interface/storage/versions'
import type { BlueskyList, BlueskyUser, BskyOAuthState } from './types'
import type { UserReference } from '../../web-interface/types/users'
import type { SharedListReference } from '../../content-sharing/types'
import type { AutoPk, IdField } from '../../storage/types'

export class BlueskyStorage extends StorageModule {
    getConfig(): StorageModuleConfig {
        return {
            collections: {
                blueskyOAuthState: {
                    version: STORAGE_VERSIONS[22].date,
                    fields: {
                        state: { type: 'string' },
                        codeVerifier: { type: 'string' },
                        createdWhen: { type: 'timestamp' },
                        expiresWhen: { type: 'timestamp' },
                    },
                    indices: [{ field: 'state', pk: true }],
                    relationships: [],
                },
                blueskyUser: {
                    version: STORAGE_VERSIONS[22].date,
                    fields: {
                        did: { type: 'string' },
                        handle: { type: 'string' },
                        avatar: { type: 'string' },
                        displayName: { type: 'string' },
                        createdWhen: { type: 'timestamp' },
                        updatedWhen: { type: 'timestamp' },
                    },
                    relationships: [{ singleChildOf: 'user' }],
                    indices: [{ field: { relationship: 'user' }, pk: true }],
                },
                blueskyList: {
                    version: STORAGE_VERSIONS[22].date,
                    fields: {
                        linkPostRef: { type: 'string' },
                        botMentionPostRef: { type: 'string' },
                        createdWhen: { type: 'timestamp' },
                        updatedWhen: { type: 'timestamp' },
                    },
                    relationships: [{ singleChildOf: 'sharedList' }],
                    indices: [
                        { field: { relationship: 'sharedList' }, pk: true },
                    ],
                },
            },
            operations: {
                createOAuthState: {
                    operation: 'createObject',
                    collection: 'blueskyOAuthState',
                },
                findOAuthState: {
                    operation: 'findObject',
                    collection: 'blueskyOAuthState',
                    args: {
                        state: '$state:string',
                    },
                },
                deleteOAuthState: {
                    operation: 'deleteObject',
                    collection: 'blueskyOAuthState',
                    args: {
                        state: '$state:string',
                    },
                },
                createBlueskyUser: {
                    operation: 'createObject',
                    collection: 'blueskyUser',
                },
                findBlueskyUserByUserId: {
                    operation: 'findObject',
                    collection: 'blueskyUser',
                    args: {
                        user: '$user:string',
                    },
                },
                findBlueskyUsersByUserIds: {
                    operation: 'findObjects',
                    collection: 'blueskyUser',
                    args: {
                        user: { $in: '$userIds:array' },
                    },
                },
                createBlueskyList: {
                    operation: 'createObject',
                    collection: 'blueskyList',
                },
                findBlueskyListBySharedList: {
                    operation: 'findObject',
                    collection: 'blueskyList',
                    args: {
                        sharedList: '$sharedList:string',
                    },
                },
            },
            accessRules: {
                permissions: {
                    blueskyUser: {
                        read: { rule: true },
                    },
                    blueskyList: {
                        read: { rule: true },
                    },
                },
            },
        }
    }

    async createOAuthState(params: BskyOAuthState): Promise<void> {
        await this.operation('createOAuthState', {
            state: params.state,
            codeVerifier: params.codeVerifier,
            createdWhen: params.createdWhen,
            expiresWhen: params.expiresWhen,
        })
    }

    async findOAuthState(params: {
        state: string
    }): Promise<BskyOAuthState | null> {
        return this.operation('findOAuthState', {
            state: params.state,
        })
    }

    async deleteOAuthState(params: { state: string }): Promise<void> {
        await this.operation('deleteOAuthState', {
            state: params.state,
        })
    }

    async findBlueskyUserByUserReference(params: {
        user: UserReference
    }): Promise<BlueskyUser | null> {
        return this.operation('findBlueskyUserByUserId', {
            user: params.user.id,
        })
    }

    async findBlueskyUsersByUserReferences(params: {
        users: UserReference[]
    }): Promise<{ [id: string]: BlueskyUser & { user: UserReference } }> {
        let users: Array<BlueskyUser & IdField> = []

        for (const ref of params.users) {
            const user = await this.operation('findBlueskyUserByUserId', {
                user: ref.id,
            })
            if (user) {
                users.push({ ...user, id: ref.id })
            }
        }

        // TODO: Figure out why this is giving a FB permissions error and replace the N findObject calls above with this
        // let users: Array<BlueskyUser & { user: AutoPk }> = await this.operation(
        //     'findBlueskyUsersByUserIds',
        //     {
        //         userIds: params.users.map((user) => user.id),
        //     },
        // )

        return Object.fromEntries(
            users.map((user) => [
                user.id,
                { ...user, user: { type: 'user-reference', id: user.id } },
            ]),
        )
    }

    async createBlueskyUserIfNeeded(
        params: BlueskyUser & { user: UserReference },
    ): Promise<void> {
        if (await this.findBlueskyUserByUserReference({ user: params.user })) {
            return
        }
        await this.operation('createBlueskyUser', {
            did: params.did,
            user: params.user.id,
            handle: params.handle,
            avatar: params.avatar,
            displayName: params.displayName,
            createdWhen: params.createdWhen,
            updatedWhen: params.updatedWhen,
        })
    }

    async createBlueskyList(params: BlueskyList): Promise<void> {
        await this.operation('createBlueskyList', {
            sharedList: params.sharedList,
            linkPostRef: params.linkPostRef,
            botMentionPostRef: params.botMentionPostRef,
            createdWhen: params.createdWhen,
            updatedWhen: params.updatedWhen,
        })
    }

    async findBlueskyListBySharedList(params: {
        sharedList: SharedListReference
    }): Promise<BlueskyList | null> {
        return this.operation('findBlueskyListBySharedList', {
            sharedList: params.sharedList.id,
        })
    }
}
