import omit from 'lodash/omit'
import type StorageManager from '@worldbrain/storex/ts'
import {
    StorageModule,
    StorageModuleConfig,
    StorageModuleConstructorArgs,
} from '@worldbrain/storex-pattern-modules/ts'
import { STORAGE_VERSIONS } from '../../web-interface/storage/versions'
import type { User, UserReference } from '../../web-interface/types/users'
import type {
    UserPublicProfile,
    UserFCMRegistration,
} from '../../web-interface/types/storex-generated/user-management'
import { augmentObjectWithReferences } from '../../storage/references'
import type {
    UserPublicProfileReference,
    GetUsersPublicDetailsResult,
} from '../types'
import type { IdField } from '../../storage/types'
import { forEachChunkAsync } from '../../storage/utils'

export default class UserStorage extends StorageModule {
    private storageManager: StorageManager

    constructor(options: StorageModuleConstructorArgs) {
        super(options)

        this.storageManager = options.storageManager
    }

    getConfig(): StorageModuleConfig {
        return {
            collections: {
                user: {
                    version: STORAGE_VERSIONS[14].date,
                    fields: {
                        id: { type: 'string' },
                        displayName: { type: 'string', optional: true },
                        platform: { type: 'string', optional: true }, // If this is a user mirroring a Discord, Slack, etc. user
                        platformId: { type: 'string', optional: true }, // User ID on Discord, Slack, etc.
                        firebaseId: { type: 'string', optional: true },
                    },
                    indices: [{ field: 'id', pk: true }],
                },
                userEmail: {
                    version: STORAGE_VERSIONS[0].date,
                    fields: {
                        address: { type: 'string' },
                        isPrimary: { type: 'boolean' },
                        isActive: { type: 'boolean' },
                    },
                    relationships: [
                        { childOf: 'user', reverseAlias: 'emails' },
                    ],
                },
                userFCMRegistration: {
                    version: STORAGE_VERSIONS[13].date,
                    fields: {
                        id: { type: 'string' },
                        token: { type: 'string' },
                        createdWhen: { type: 'timestamp' },
                    },
                    relationships: [
                        {
                            childOf: 'user',
                            reverseAlias: 'fcmRegistration',
                        },
                    ],
                    groupBy: [{ subcollectionName: 'objects', key: 'user' }],
                    indices: [{ field: 'id', pk: true }],
                },
                userPublicProfile: {
                    version: STORAGE_VERSIONS[6].date,
                    fields: {
                        websiteURL: { type: 'string', optional: true },
                        mediumURL: { type: 'string', optional: true },
                        twitterURL: { type: 'string', optional: true },
                        substackURL: { type: 'string', optional: true },
                        bio: { type: 'string', optional: true },
                        avatarURL: { type: 'string', optional: true },
                        paymentPointer: { type: 'string', optional: true },
                    },
                    relationships: [
                        {
                            singleChildOf: 'user',
                            reverseAlias: 'publicProfile',
                        },
                    ],
                    indices: [{ field: { relationship: 'user' }, pk: true }],
                },
            },
            operations: {
                createUser: {
                    operation: 'createObject',
                    collection: 'user',
                },
                updateUser: {
                    operation: 'updateObject',
                    collection: 'user',
                    args: [{ id: '$id' }, '$updates'],
                },
                findUserById: {
                    operation: 'findObject',
                    collection: 'user',
                    args: { id: '$id:pk' },
                },
                findUserByPlatformId: {
                    operation: 'findObject',
                    collection: 'user',
                    args: {
                        platform: '$platform:string',
                        platformId: '$platformId:string',
                    },
                },
                findUsersByIds: {
                    operation: 'findObjects',
                    collection: 'user',
                    args: { id: { $in: '$ids:array:pk' } },
                },
                createUserPublicProfile: {
                    operation: 'createObject',
                    collection: 'userPublicProfile',
                },
                updateUserPublicProfile: {
                    operation: 'updateObjects',
                    collection: 'userPublicProfile',
                    args: [{ user: '$user' }, '$updates'],
                },
                findUserPublicProfileById: {
                    operation: 'findObject',
                    collection: 'userPublicProfile',
                    args: { user: '$user:pk' },
                },
                findUserPublicProfilesByIds: {
                    operation: 'findObjects',
                    collection: 'userPublicProfile',
                    args: { user: { $in: '$ids:array:pk' } },
                },
                createUserFCMRegistration: {
                    operation: 'createObject',
                    collection: 'userFCMRegistration',
                },
                findUserFcmRegistration: {
                    operation: 'findObject',
                    collection: 'userFCMRegistration',
                    args: { user: '$user:pk', token: '$token:string' },
                },
                findUserFcmRegistrations: {
                    operation: 'findObjects',
                    collection: 'userFCMRegistration',
                    args: { user: '$user:pk' },
                },
                findUserFcmRegistrationsByTokens: {
                    operation: 'findObjects',
                    collection: 'userFCMRegistration',
                    args: { user: '$user:pk', token: { $in: '$tokens:pk[]' } },
                },
                deleteUserFcmRegistrationsByUser: {
                    operation: 'deleteObjects',
                    collection: 'userFCMRegistration',
                    args: { user: '$user:pk' },
                },
                deleteUserFcmRegistrationsByIds: {
                    operation: 'deleteObjects',
                    collection: 'userFCMRegistration',
                    args: { id: { $in: '$ids:pk[]' }, user: '$user:pk' },
                },
            },
            accessRules: {
                ownership: {
                    user: {
                        field: 'id',
                        access: ['create', 'update'],
                    },
                    userPublicProfile: {
                        field: 'user',
                        access: ['create', 'update'],
                    },
                    userFCMRegistration: {
                        field: 'user',
                        access: 'full',
                    },
                },
                permissions: {
                    user: {
                        read: { rule: true },
                    },
                    userPublicProfile: {
                        read: { rule: true },
                    },
                },
            },
        }
    }

    async findUserByPlatformId(
        platform: string,
        platformId: string,
    ): Promise<User | null> {
        return this.operation('findUserByPlatformId', {
            platform,
            platformId,
        })
    }

    async ensureUser(user: User, userReference: UserReference): Promise<User> {
        const foundUser = await this.operation('findUserById', {
            id: userReference.id,
        })
        if (foundUser) {
            return foundUser
        }

        return (
            await this.operation('createUser', {
                id: userReference.id,
                displayName: user.displayName ?? null,
                platformId: user.platformId ?? null,
                platform: user.platform ?? null,
            })
        ).object
    }

    async getUser(userReference: UserReference): Promise<User | null> {
        const foundUser = await this.operation('findUserById', {
            id: userReference.id,
        })
        return foundUser
    }

    async updateUser(
        userReference: UserReference,
        options: { knownStatus?: 'exists' | 'new' },
        updates: Partial<User>,
    ) {
        const status =
            options.knownStatus ??
            ((await this.operation('findUserById', { id: userReference.id }))
                ? 'exists'
                : 'new')
        if (status === 'new') {
            await this.operation('createUser', {
                id: userReference.id,
                ...updates,
            })
        } else {
            await this.operation('updateUser', {
                id: userReference.id,
                updates,
            })
        }
    }

    getUserReference(options: { userID: string | number }): UserReference {
        return { type: 'user-reference', id: options.userID }
    }

    // async deleteUser(userReference: UserReference) {
    //     const promises: Array<Promise<void>> = []

    //     const accountCollections = collectAccountCollections(this.storageManager.registry)
    //     for (const [collectionName, collectedInfo] of Object.entries(accountCollections)) {
    //         const accountCollectionInfo = ACCOUNT_COLLECTIONS[collectionName]
    //         if (accountCollectionInfo.onAccountDelete === 'delete') {
    //             promises.push(this.storageManager.collection(collectionName).deleteObjects({
    //                 [collectedInfo.alias]: userReference.id
    //             }))
    //         }
    //     }
    //     await Promise.all(promises)
    // }

    async ensureUserPublicProfileExists(
        userPublicProfile: UserPublicProfile,
        userReference: UserReference,
    ): Promise<User> {
        const foundProfile = await this.operation('findUserPublicProfileById', {
            id: userReference.id,
        })
        if (foundProfile) {
            return foundProfile
        }

        return (
            await this.operation('createUserPublicProfile', {
                user: userReference.id,
                ...userPublicProfile,
            })
        ).object
    }

    async getUserPublicProfile(userReference: UserReference) {
        const foundProfile = await this.operation('findUserPublicProfileById', {
            user: userReference.id,
        })
        const relations = {
            user: 'user-reference' as UserReference['type'],
        }
        return augmentObjectWithReferences<
            UserPublicProfile,
            UserPublicProfileReference,
            typeof relations
        >(foundProfile, 'user-public-profile-reference', relations)
    }

    async getUsersPublicDetails(
        userReferences: UserReference[],
    ): Promise<GetUsersPublicDetailsResult> {
        const ids = userReferences.map((ref) => ref.id)
        const foundUsers: Array<User & { id: string }> = await this.operation(
            'findUsersByIds',
            { ids },
        )
        const foundProfiles: Array<UserPublicProfile & { user: string }> =
            await this.operation('findUserPublicProfilesByIds', { ids })

        const returned = {}
        for (const user of foundUsers) {
            returned[user.id] = { user: omit(user, ['id']) }
        }
        for (const profile of foundProfiles) {
            returned[profile.user] = {
                ...(returned[profile.user] ?? {}),
                profile: omit(profile, ['user']),
            }
        }
        return returned
    }

    async createOrUpdateUserPublicProfile(
        userReference: UserReference,
        options: { knownStatus?: 'exists' | 'new' },
        updates: Partial<UserPublicProfile>,
    ) {
        const finalUpdates: { [key: string]: string } = {}
        for (const fieldName of [
            'websiteURL',
            'mediumURL',
            'twitterURL',
            'substackURL',
            'bio',
            'avatarURL',
            'paymentPointer',
        ] as Array<keyof UserPublicProfile>) {
            finalUpdates[fieldName] = updates[fieldName] ?? ''
        }

        const status =
            options.knownStatus ??
            ((await this.operation('findUserPublicProfileById', {
                user: userReference.id,
            }))
                ? 'exists'
                : 'new')
        if (status === 'new') {
            await this.operation('createUserPublicProfile', {
                user: userReference.id,
                ...finalUpdates,
            })
        } else {
            await this.operation('updateUserPublicProfile', {
                user: userReference.id,
                updates: finalUpdates,
            })
        }
    }

    async addUserFCMRegistrationToken(
        userReference: UserReference,
        token: string,
        createdWhen = Date.now(),
    ): Promise<void> {
        const existingToken = await this.operation('findUserFcmRegistration', {
            user: userReference.id,
            token,
        })

        if (existingToken == null) {
            await this.operation('createUserFCMRegistration', {
                user: userReference.id,
                createdWhen,
                token,
            })
        }
    }

    async getUserFCMRegistrationTokens(
        userReference: UserReference,
    ): Promise<UserFCMRegistration[]> {
        const registrations: UserFCMRegistration[] = await this.operation(
            'findUserFcmRegistrations',
            {
                user: userReference.id,
            },
        )
        return registrations.sort((a, b) => b.createdWhen - a.createdWhen)
    }

    async deleteUserFCMRegistrationsByTokens(
        userReference: UserReference,
        tokens: string[],
    ): Promise<void> {
        // Chunk so we don't hit the 30 $in param limit
        await forEachChunkAsync(
            tokens,
            async (tokensChunk) => {
                let registrations: Array<UserFCMRegistration & IdField> =
                    await this.operation('findUserFcmRegistrationsByTokens', {
                        user: userReference.id,
                        tokens,
                    })

                await this.operation('deleteUserFcmRegistrationsByIds', {
                    ids: registrations.map((registration) => registration.id),
                    user: userReference.id,
                })
            },
            30,
        )
    }

    async deleteUserFCMRegistrations(user: UserReference): Promise<void> {
        await this.operation('deleteUserFcmRegistrationsByUser', {
            user: user.id,
        })
    }
}
