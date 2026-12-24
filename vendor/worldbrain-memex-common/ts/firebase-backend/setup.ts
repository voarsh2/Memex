import type firebaseModule from 'firebase-admin'
import fetch from 'node-fetch'
import StorageManager from '@worldbrain/storex/ts'
import { FirestoreStorageBackend } from '@worldbrain/storex-backend-firestore'
import { registerModuleMapCollections } from '@worldbrain/storex-pattern-modules/ts'
import ContentConversationStorage from '../content-conversations/storage'
import ContentSharingStorage from '../content-sharing/storage'
import UserStorage from '../user-management/storage'
import GetStreamActivityStreamService from '../activity-streams/services/getstream'
import type {
    FunctionsBackendStorage,
    FunctionsBackendServices,
    RequiredFunctionV2Modules,
    FunctionsConfigGetter,
} from './types'
import { STORAGE_HOOKS } from '../storage/hooks'
import { StorageHook } from '../storage/hooks/types'
import { UserReference } from '../web-interface/types/users'
import ActivityFollowsStorage from '../activity-follows/storage'
import StorexActivityStreamsStorage from '../activity-streams/storage'
import { ContentSharingBackend } from '../content-sharing/backend'
import { FirebaseUserMessageService } from '../user-messages/service/firebase'
import StorexPersonalCloudService from '../personal-cloud/service/storex'
import PersonalCloudStorage from '../personal-cloud/storage'
import PersonalAnalyticsStorage from '../analytics/storage'
import DiscordStorage from '../discord/storage'
import { DiscordRetroSyncStorage } from '../discord/queue'
import { captureException } from './sentry'
import { PushMessagingService } from '../push-messaging'
import { SlackRetroSyncStorage } from '../slack/storage/retro-sync'
import SlackStorage from '../slack/storage'
import { normalizeUrl } from '../url-utils/normalize'
import { FirebaseAdminPersonalCloudMediaBackend } from '../personal-cloud/backend/firebase-admin'
import fetchPDFData from '../page-indexing/fetch-page-data/fetch-pdf-data.node'
import type {
    FirestoreEvent,
    QueryDocumentSnapshot,
} from 'firebase-functions/v2/firestore'
import { PublicApiStorage } from '../public-api/storage'
import { PublicApiService } from '../public-api/service'
import { UploadsStorage } from '../uploads/storage'
import { PdfUploadBackend } from '../pdf/uploads/backend'
import { BlueskyStorage } from '../bsky/storage'
import { BlueskyService } from '../bsky/service'

export async function createStorage(options: {
    firebase: typeof firebaseModule
}): Promise<FunctionsBackendStorage> {
    const storageManager = new StorageManager({
        backend: new FirestoreStorageBackend({
            firestore: options.firebase.firestore() as any,
            firebaseModules: {
                serverTimestamp:
                    options.firebase.firestore.FieldValue.serverTimestamp,
                documentId: options.firebase.firestore.FieldPath.documentId,
                fromMillis: options.firebase.firestore.Timestamp.fromMillis,
            } as any,
        }),
    })
    const contentSharing = new ContentSharingStorage({
        storageManager,
        autoPkType: 'string',
    })
    const modules: FunctionsBackendStorage['modules'] = {
        users: new UserStorage({ storageManager }),
        bluesky: new BlueskyStorage({ storageManager }),
        activityFollows: new ActivityFollowsStorage({ storageManager }),
        activityStreams: new StorexActivityStreamsStorage({ storageManager }),
        analytics: new PersonalAnalyticsStorage({ storageManager }),
        contentSharing: contentSharing,
        slack: new SlackStorage({ storageManager }),
        slackRetroSync: new SlackRetroSyncStorage({ storageManager }),
        contentConversations: new ContentConversationStorage({
            storageManager,
            contentSharing,
            autoPkType: 'string',
        }),
        personalCloud: new PersonalCloudStorage({
            storageManager,
            autoPkType: 'string',
        }),
        discord: new DiscordStorage({ storageManager }),
        discordRetroSync: new DiscordRetroSyncStorage({ storageManager }),
        publicApi: new PublicApiStorage({ storageManager }),
        uploads: new UploadsStorage({ storageManager }),
    }
    registerModuleMapCollections(storageManager.registry, modules as any)
    await storageManager.finishInitialization()

    return {
        manager: storageManager,
        modules,
    }
}

export function createFunctionsServices(options: {
    firebase: typeof firebaseModule
    storage: FunctionsBackendStorage
    getConfig: FunctionsConfigGetter
    getCurrentUserId: () => Promise<number | string | null>
    getSqlStorageMananager?: () => Promise<StorageManager>
}): FunctionsBackendServices {
    const userMessages = new FirebaseUserMessageService({
        firebase: options.firebase as any,
        auth: { getCurrentUserId: options.getCurrentUserId },
    })
    const config = options.getConfig()
    const credentials = config?.content_sharing?.cloudflare_worker_credentials
    if (!credentials) {
        throw new Error(
            'Cloudflare credentials were not supplied to Cloud Function - Please set via FB CLI "functions:config:set content_sharing.cloudflare_worker_credentials="XXX""',
        )
    }
    const activityStreams = new GetStreamActivityStreamService({
        apiKey: config.getstreams?.key!,
        apiSecret: config.getstreams?.secret!,
        getCurrentUserId: options.getCurrentUserId,
        storage: options.storage.modules,
    })
    const pushMessaging = new PushMessagingService({
        storageModules: options.storage.modules,
        fbMessaging: options.firebase.messaging(),
    })
    return {
        pushMessaging,
        activityStreams,
        bluesky: new BlueskyService({
            getConfig: options.getConfig,
            storageModules: options.storage.modules,
        }),
        contentSharing: new ContentSharingBackend({
            secretPlainText: credentials,
            fetch,
            fbAuth: () => {
                const auth = options.firebase.auth()
                return {
                    getUser: auth.getUser,
                    getUsers: auth.getUsers,
                }
            },
            sendPrivateListEmailInvite: async (emailAddress, details) => {
                try {
                    const response = await fetch(
                        'https://app.loops.so/api/v1/transactional',
                        {
                            method: 'POST',
                            headers: {
                                'Content-Type': 'application/json',
                                Authorization:
                                    'Bearer dc0d1400e957513c6e0af6e2fbfb4b67',
                            },
                            body: JSON.stringify({
                                transactionalId: 'clnpua9jn00ccl30o3tzn5exl',
                                email: emailAddress,
                                dataVariables: {
                                    accessType:
                                        details.roleID === 800
                                            ? '"Contribute"'
                                            : '"Read & Reply"',
                                    expiresWhen: 'in 2 days',
                                    spaceName: details.spaceName,
                                    spaceURLwithKey: details.spaceURLwithKey,
                                },
                            }),
                        },
                    )
                    if (!response.ok) {
                        console.error(
                            `Failed to send email: ${response.statusText}`,
                        )
                        return { status: 'failure' }
                    }
                    return { status: 'success' }
                } catch (error) {
                    console.error(`Failed to send email: ${error.message}`)
                    return { status: 'failure' }
                }
                console.warn(
                    `UNIMPLEMENTED: sending private list email invite to ${emailAddress} - details: ${details}`,
                )
                return { status: 'failure' }
            },
            normalizeUrl,
            fetchPDFData,
            captureException,
            getConfig: options.getConfig,
            storageManager: options.storage.manager,
            storageModules: options.storage.modules,
            getSqlStorageMananager: options.getSqlStorageMananager,
            getCurrentUserId: options.getCurrentUserId,
            services: { pushMessaging },
        }),
        userMessages,
        personalCloud: new StorexPersonalCloudService({
            storageManager: options.storage.manager,
            getSqlStorageMananager: options.getSqlStorageMananager,
            storageModules: options.storage.modules,
            services: { activityStreams, pushMessaging },
            getCurrentUserId: options.getCurrentUserId,
            getConfig: options.getConfig,
            getNow: () => Date.now(),
            captureException,
            fetch,
        }),
        publicApi: new PublicApiService({
            generateKey: () =>
                options.firebase.firestore().collection('personalApiKey').doc()
                    .id,
            storageModules: options.storage.modules,
            getCurrentUserId: options.getCurrentUserId,
        }),
        pdfUploads: new PdfUploadBackend({
            getCurrentUserId: options.getCurrentUserId,
            secretPlainText: credentials,
            storageManager: options.storage.manager,
        }),
    }
}

function createWildcardPattern(
    collectionName: string,
    numberOfGroups: number,
): string {
    const parts = [collectionName]
    for (let i = 0; i < numberOfGroups; ++i) {
        parts.push(`{document${i}}`)
        parts.push(`{collection${i}}`)
    }
    parts.push('{id}')
    return parts.join('/')
}

function createFirestoreTrigger({
    hook,
    ...params
}: {
    hook: StorageHook
    firebase: typeof firebaseModule
    functions: RequiredFunctionV2Modules
    getConfig: FunctionsConfigGetter
    getStorage: () => Promise<FunctionsBackendStorage>
}) {
    async function callHook(event: FirestoreEvent<QueryDocumentSnapshot>) {
        const userReference: UserReference | null = hook.userField
            ? {
                  type: 'user-reference',
                  id: event.data.get(hook.userField),
              }
            : null

        const storage = await params.getStorage()
        const services = createFunctionsServices({
            storage,
            firebase: params.firebase,
            getConfig: params.getConfig,
            getCurrentUserId: async () => userReference?.id ?? null,
        })

        await hook.function({
            fetch,
            normalizeUrl,
            captureException,
            getConfig: params.getConfig,
            storageManager: storage.manager,
            storageModules: storage.modules,
            operation: hook.operation,
            collection: hook.collection,
            objectId: event.data.id,
            getNow: () => Date.now(),
            personalCloudMediaBackend:
                new FirebaseAdminPersonalCloudMediaBackend({
                    storageManager: storage.manager,
                    firebase: params.firebase,
                }),
            getObject: async () => {
                const pkIndex = storage.manager.registry.collections[
                    hook.collection
                ].pkIndex as string
                return {
                    [pkIndex]: event.data.id,
                    ...event.data.data(),
                } as any
            },
            services,
            backendServices: services,
            userReference,
        })
    }

    const wildcard = createWildcardPattern(hook.collection, hook.numberOfGroups)
    if (hook.operation === 'create') {
        return params.functions.firestore.onDocumentCreated(wildcard, callHook)
    } else if (hook.operation === 'delete') {
        return params.functions.firestore.onDocumentDeleted(wildcard, callHook)
    } else {
        throw new Error(
            `Found hook with unkown operation type: ${hook.operation}`,
        )
    }
}

export function createFirestoreTriggers(options: {
    firebase: typeof firebaseModule
    functions: RequiredFunctionV2Modules
    getConfig: FunctionsConfigGetter
}) {
    let storage: FunctionsBackendStorage

    const hooks: any = {}
    for (const [hookName, hook] of Object.entries(STORAGE_HOOKS)) {
        hooks[hookName] = createFirestoreTrigger({
            hook,
            firebase: options.firebase,
            functions: options.functions,
            getConfig: options.getConfig,
            getStorage: async () => {
                if (!storage) {
                    storage = await createStorage(options)
                }
                return storage
            },
        })
    }
    return hooks
}
