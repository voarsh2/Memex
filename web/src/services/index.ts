import type { ServerAddress } from '@worldbrain/memex-common/ts/sync-server/client'
import {
    serverActivityStreamsService,
    serverActivityStreamsStorage,
    serverFollowMethods,
} from '@worldbrain/memex-common/ts/sync-server/follows'
import { serverListKeyMethods } from '@worldbrain/memex-common/ts/sync-server/invites'
import type { ActivityStreamsService } from '@worldbrain/memex-common/ts/activity-streams/types'
import { History } from 'history'
import type nodeFetch from 'node-fetch'
import firebaseModule from 'firebase/compat/app'
import { firebaseService } from '@worldbrain/memex-common/ts/firebase-backend/services/client'
import FirebaseFunctionsActivityStreamsService from '@worldbrain/memex-common/ts/activity-streams/services/firebase-functions/client'
import MemoryStreamsService from '@worldbrain/memex-common/ts/activity-streams/services/memory'
import { MemoryUserMessageService } from '@worldbrain/memex-common/ts/user-messages/service/memory'
import { FirebaseUserMessageService } from '@worldbrain/memex-common/ts/user-messages/service/firebase'
import { ContentSharingBackend } from '@worldbrain/memex-common/ts/content-sharing/backend/index'
import { ContentSharingBackendInterface } from '@worldbrain/memex-common/ts/content-sharing/backend/types'
import { AutoPk, BackendType } from '../types'
import { Storage } from '../storage/types'
import ROUTES from '../routes'
import ContentConversationsService from '../features/content-conversations/services/content-conversations'
import { Services } from './types'
import OverlayService from './overlay'
import LogicRegistryService from './logic-registry'
import FixtureService, {
    FixtureFetcher,
    defaultFixtureFetcher,
} from './fixtures'
import RouterService from './router'
import { AuthService } from './auth/types'
import ServerAuthService from './auth/server'
import { connectToExtension } from './auth/extension-bridge'
import { openAccess, ServerLibrary } from './server/library'
import { serverNotePageMethods } from './server/note-page'
import { serverUserMethods } from '@worldbrain/memex-common/ts/sync-server/users'
import { setSelfHostedWebUrl } from '@worldbrain/memex-common/ts/content-sharing/utils'
import { ServerReplyStorage } from './server/conversations'
import { ServerSearchService } from './server/search'
import ServerContentSharingBackend from './server/backend'
import { SupabaseAuthService } from '@worldbrain/memex-common/ts/sync-server/auth'
import { ServerStateStore } from '@worldbrain/memex-common/ts/sync-server/store'
import FirebaseAuthService from './auth/firebase'
import MemoryAuthService from './auth/memory'
import { ScenarioService } from './scenarios'
import { DeviceService } from './device'
import { LimitedWebStorage } from '../utils/web-storage/types'
import CallModifier from '../utils/call-modifier'
import { DocumentTitleService } from './document-title'
import UserManagementService from '../features/user-management/service'
import { MemoryLocalStorageService } from './local-storage/memory'
import { BrowserLocalStorageService } from './local-storage/browser'
import { ListKeysService } from '../features/content-sharing/service'
import { ProgramQueryParams } from '../setup/types'
import ClipboardService from './clipboard'
import type { YoutubeServiceOptions } from '@worldbrain/memex-common/ts/services/youtube/types'
import { YoutubeService } from '@worldbrain/memex-common/ts/services/youtube'
import { MemexExtensionService } from './memex-extension'
import { AnalyticsService } from './analytics'
import { FullTextSearchService } from './full-text-search'
import { SummarizationService } from '@worldbrain/memex-common/ts/summarization'
import { normalizeUrl } from '@worldbrain/memex-common/ts/url-utils/normalize'
import type { ExtractedPDFData } from '@worldbrain/memex-common/ts/page-indexing/types'
import { determineEnv } from '../utils/runtime-environment'
import { CLOUDFLARE_WORKER_URLS } from '@worldbrain/memex-common/ts/content-sharing/storage/constants'
import { ImageSupportInterface } from '@worldbrain/memex-common/ts/image-support/types'
import { PublicApiServiceInterface } from '@worldbrain/memex-common/ts/public-api/types'
import { PdfUploadService } from '@worldbrain/memex-common/ts/pdf/uploads/service'
import type { GenerateServerID } from '@worldbrain/memex-common/ts/content-sharing/service/types'
import { BlueskyService } from '@worldbrain/memex-common/ts/bsky/service'
import type { BlueskyServiceInterface } from '@worldbrain/memex-common/ts/bsky/service/types'
import { ConsumptionProgressService } from '../features/consumption-progress/service'
import { doesMemexExtDetectionElExist } from '@worldbrain/memex-common/ts/common-ui/utils/content-script'
import { runInBackground } from 'src/util/webextensionRPC'
import type { ConsumptionProgressInterface } from 'src/consumption-progress/types'

export function createServices(options: {
    server?: ServerAddress | null
    backend: BackendType
    fetch: typeof nodeFetch | typeof window.fetch
    storage: Storage
    history: History
    queryParams: ProgramQueryParams
    localStorage: LimitedWebStorage
    uiMountPoint?: Element
    firebase?: typeof firebaseModule
    logLogicEvents?: boolean
    fixtureFetcher?: FixtureFetcher
    clipboard: Pick<Clipboard, 'writeText'>
    youtubeOptions: YoutubeServiceOptions
    imageSupport: ImageSupportInterface
    generateServerId: GenerateServerID
    fetchPDFData?: (
        fullPageUrl: string,
        proxyUrl?: string,
    ) => Promise<ExtractedPDFData>
}): Services {
    const firebase = options.firebase ?? firebaseModule
    const logicRegistry = new LogicRegistryService({
        logEvents: options.logLogicEvents,
    })
    const device = new DeviceService({
        rootElement: options.uiMountPoint ?? {
            clientWidth: 600,
            clientHeight: 800,
        },
    })
    const analytics = new AnalyticsService()

    let auth: AuthService
    let library: ServerLibrary | undefined
    let serverActivityStreams: ActivityStreamsService | undefined
    if (
        options.backend === 'firebase' ||
        options.backend === 'firebase-emulator'
    ) {
        options.imageSupport.generateImageId = async () =>
            options.generateServerId('images').toString()
        auth = new FirebaseAuthService(firebase, {
            storage: options.storage,
            localStorage: options.localStorage,
            analyticsService: analytics,
        })
        if (process.env.NODE_ENV === 'development') {
            if (options.backend === 'firebase-emulator') {
                firebase.database().useEmulator('localhost', 9000)
                firebase.firestore().useEmulator('localhost', 8080)
                firebase.auth().useEmulator('http://localhost:9099/')
            }
            if (
                options.backend === 'firebase-emulator' ||
                process.env.REACT_APP_USE_FUNCTIONS_EMULATOR === 'true'
            ) {
                console.log('Using *emulated* Firebase Functions')
                firebaseModule
                    .functions()
                    .useFunctionsEmulator('http://localhost:5001')
            } else {
                console.log('Using *real* Firebase Functions')
            }
        }
    } else if (options.backend === 'memory') {
        let imageId = 1
        options.imageSupport.generateImageId = async () =>
            (++imageId).toString()
        if (options.server) {
            // Links made here are to here
            setSelfHostedWebUrl(window.location.origin)
            const session = new SupabaseAuthService({
                store: new ServerStateStore({
                    get: async (key) => ({
                        [key]: JSON.parse(
                            window.localStorage.getItem(key) ?? 'null',
                        ),
                    }),
                    set: async (items) => {
                        for (const [key, value] of Object.entries(items)) {
                            window.localStorage.setItem(
                                key,
                                JSON.stringify(value),
                            )
                        }
                    },
                }),
            })
            library = new ServerLibrary({
                auth: session,
                address: options.server,
            })
            // The extension may have saved things while this tab was away
            const saved = library
            document.addEventListener('visibilitychange', () => {
                if (document.visibilityState === 'visible') {
                    saved.forget()
                }
            })
            Object.assign(options.storage.serverModules.contentSharing, {
                ...serverNotePageMethods(library),
                ...serverListKeyMethods(session),
            })
            const address = options.server
            Object.assign(
                options.storage.serverModules.activityFollows,
                serverFollowMethods(session),
            )
            Object.assign(
                options.storage.serverModules.activityStreams,
                serverActivityStreamsStorage(session),
            )
            serverActivityStreams = serverActivityStreamsService(session)
            Object.assign(
                options.storage.serverModules.users,
                serverUserMethods(() => openAccess(session, address)),
            )
            const serverAuth = new ServerAuthService({
                server: session,
                storage: options.storage,
                address: options.server,
            })
            connectToExtension(serverAuth)
            auth = serverAuth
        } else {
            auth = new MemoryAuthService({ storage: options.storage })
        }
    } else {
        throw new Error(
            `Tried to create services with unknown backend: '${options.backend}'`,
        )
    }
    const router = new RouterService({
        routes: ROUTES,
        auth,
        history: options.history,
        queryParams: options.queryParams,
        setBeforeLeaveHandler: (handler) => {
            window.onbeforeunload = handler
        },
    })

    const callModifier = new CallModifier()
    const fixtures = new FixtureService({
        storage: options.storage,
        fixtureFetcher: options.fixtureFetcher ?? defaultFixtureFetcher,
    })
    const executeFirebaseCall: (
        name: string,
        params: any,
    ) => Promise<any> = async (name, params) => {
        const functions = firebase.functions()
        const result = await functions.httpsCallable(name)(params)
        return result.data
    }
    const activityStreams = serverActivityStreams
        ? serverActivityStreams
        : options.backend === 'memory'
          ? new MemoryStreamsService({
                storage: options.storage.serverModules,
                getCurrentUserId: async () =>
                    services.auth.getCurrentUserReference()?.id,
            })
          : new FirebaseFunctionsActivityStreamsService({
                executeCall: executeFirebaseCall,
            })
    const userManagement = new UserManagementService({
        storage: options.storage.serverModules.users,
        auth,
    })

    const localStorage =
        options.backend === 'memory'
            ? new MemoryLocalStorageService()
            : new BrowserLocalStorageService(options.localStorage)
    const userMessages =
        options.backend === 'memory'
            ? new MemoryUserMessageService()
            : new FirebaseUserMessageService({
                  firebase,
                  auth: {
                      getCurrentUserId: async () =>
                          services.auth.getCurrentUserReference()?.id ?? null,
                  },
              })
    const inBrowserBackend = (
        dependencies: ConstructorParameters<typeof ContentSharingBackend>[0],
    ) =>
        library
            ? new ServerContentSharingBackend(dependencies, {
                  library,
                  auth,
                  inviteKey: () => router.getQueryParam('key') || null,
              })
            : new ContentSharingBackend(dependencies)
    const contentSharingBackend =
        options.backend === 'memory'
            ? inBrowserBackend({
                  secretPlainText: 'my-test-secret',
                  // TODO: Set up better FB Auth mocks for meta UI
                  fbAuth: () => ({
                      getUser: async () =>
                          ({ uid: '1', email: 'test@test.com' }) as any,
                      getUsers: async () => ({ users: [], notFound: [] }),
                  }),
                  sendPrivateListEmailInvite: async () => ({
                      status: 'success',
                  }),
                  services: { pushMessaging: undefined }, // TODO: Set up push messaging service for meta UI
                  storageManager: options.storage.serverStorageManager,
                  storageModules: options.storage.serverModules,
                  getCurrentUserId: async () =>
                      auth.getCurrentUserReference()?.id ?? null,
                  getConfig: () => ({ content_sharing: {} }),
                  captureException: async (err) =>
                      console.warn(
                          'in-memory ContentSharingBackend: encountered error: ' +
                              err.message,
                      ),
                  fetch: options.fetch as any,
                  fetchPDFData: options.fetchPDFData!,
                  normalizeUrl,
              })
            : firebaseService<ContentSharingBackendInterface>(
                  'contentSharing',
                  executeFirebaseCall,
              )
    const bluesky =
        options.backend === 'memory'
            ? new BlueskyService({
                  storageModules: options.storage.serverModules,
                  getConfig: () => ({
                      deployment: {
                          environment:
                              determineEnv() === 'production'
                                  ? 'production'
                                  : 'staging',
                      },
                  }),
              })
            : firebaseService<BlueskyServiceInterface>(
                  'bsky',
                  executeFirebaseCall,
              )

    const services: Services = {
        overlay: new OverlayService(),
        clipboard: new ClipboardService({
            clipboard: options.clipboard,
        }),
        logicRegistry,
        device,
        auth,
        library,
        router,
        bluesky,
        fixtures,
        localStorage,
        userMessages,
        memexExtension: new MemexExtensionService(),
        scenarios: new ScenarioService({
            services: { fixtures: fixtures, logicRegistry, auth },
            modifyCalls: (getModifications) => {
                callModifier.modify(
                    { storage: options.storage, services },
                    getModifications,
                )
            },
            executeWithContext: async (f) => {
                return f({ storage: options.storage, services })
            },
        }),
        documentTitle: new DocumentTitleService({
            set: (title) => {
                document.title = title
            },
            get: () => document.title,
        }),
        activityStreams,
        userManagement,
        contentSharing: { backend: contentSharingBackend },
        listKeys: new ListKeysService({
            isAuthenticated: () => !!auth.getCurrentUser(),
            storage: options.storage.serverModules,
            backend: contentSharingBackend,
            router,
        }),
        contentConversations: new ContentConversationsService({
            storage: library
                ? new ServerReplyStorage(library)
                : options.storage.serverModules.contentConversations,
            services: { activityStreams, router },
            auth,
        }),
        youtube: new YoutubeService(options.youtubeOptions),
        analytics,
        summarization: new SummarizationService({
            serviceURL:
                determineEnv() === 'production'
                    ? CLOUDFLARE_WORKER_URLS.production
                    : CLOUDFLARE_WORKER_URLS.staging,
        }),
        fullTextSearch: library
            ? new ServerSearchService(library, auth, () => library.listConsumptionProgress())
            : new FullTextSearchService(),
        publicApi: firebaseService<PublicApiServiceInterface>(
            'publicApi',
            executeFirebaseCall,
        ),
        pdfUploadService: new PdfUploadService({
            callFirebaseFunction: executeFirebaseCall,
            dataUrlToBlob: () => {
                throw new Error('Should not get here')
            },
            env:
                process.env.NODE_ENV === 'production'
                    ? 'production'
                    : 'staging',
        }),
        consumptionProgress: new ConsumptionProgressService(
            library
                ? {
                      getVideo: ({ resourceKey }) =>
                          library!.getConsumptionProgress(resourceKey),
                      setVideo: (progress) =>
                          library!.setConsumptionProgress(progress),
                      delete: ({ resourceKey }) =>
                          library!.deleteConsumptionProgress(resourceKey),
                      getReading: (resourceKey) =>
                          library!.getReadingConsumptionProgress(resourceKey),
                      saveReading: (progress) =>
                          library!.setReadingConsumptionProgress(progress),
                      deleteReading: ({ resourceKey }) =>
                          library!.deleteReadingConsumptionProgress(resourceKey),
                      list: () => library!.listConsumptionProgress(),
                      listSessions: () => library!.listConsumptionSessions(),
                      addSession: (session) =>
                          library!.addConsumptionSession(session),
                      restart: (progress) =>
                          progress.kind === 'video'
                              ? library!.setConsumptionProgress(progress)
                              : library!.setReadingConsumptionProgress(progress),
                      deviceId: () => library!.webDeviceId(),
                      watch: (onChange) => library!.watch(onChange),
                      isPageKept: (url) => library!.isPageKept(url),
                  }
                : doesMemexExtDetectionElExist()
                ? {
                      getVideo: (params) => runInBackground<ConsumptionProgressInterface<'caller'>>().getVideoConsumptionProgress(params),
                      setVideo: (progress) => runInBackground<ConsumptionProgressInterface<'caller'>>().setVideoConsumptionProgress(progress),
                      delete: (params) => runInBackground<ConsumptionProgressInterface<'caller'>>().deleteConsumptionProgress(params),
                      getReading: (resourceKey) => runInBackground<ConsumptionProgressInterface<'caller'>>().getReadingConsumptionProgress({resourceKey}),
                      saveReading: (progress) => runInBackground<ConsumptionProgressInterface<'caller'>>().setReadingConsumptionProgress(progress),
                      deleteReading: (params) => runInBackground<ConsumptionProgressInterface<'caller'>>().deleteReadingConsumptionProgress(params),
                      list: () => runInBackground<ConsumptionProgressInterface<'caller'>>().listConsumptionProgress(),
                      listSessions: () => runInBackground<ConsumptionProgressInterface<'caller'>>().listConsumptionSessions(),
                      isPageKept: (url) => runInBackground<ConsumptionProgressInterface<'caller'>>().isPageKept({url}),
                      // The extension keeps the history as it saves
                      addSession: async () => {},
                      restart: ({ resourceKey }) => runInBackground<ConsumptionProgressInterface<'caller'>>().restartConsumptionProgress({resourceKey}),
                  }
                : undefined,
        ),
    }

    return services
}
