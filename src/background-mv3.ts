import { parseHTML } from 'linkedom/worker'
import { SharedListRoleID } from '@worldbrain/memex-common/ts/content-sharing/types'
import { serverListKeyMethods } from '@worldbrain/memex-common/ts/sync-server/invites'
import {
    followedSharedLists,
    serverActivityStreamsService,
    serverActivityStreamsStorage,
    serverFollowedListBackend,
    serverSharedNoteMethods,
} from '@worldbrain/memex-common/ts/sync-server/follows'
import { serverConversationMethods } from '@worldbrain/memex-common/ts/sync-server/conversations'
import { serverUserMethods } from '@worldbrain/memex-common/ts/sync-server/users'
import { followWebAppAddress } from 'src/sync/server/web-url'
import { bridgeWebApp } from 'src/sync/server/web-app-bridge'
import { transformPageHTML } from 'src/page-analysis/transform-page-html'
import {
    setupRpcConnection,
    setupRemoteFunctionsImplementations,
} from './util/webextensionRPC'
import { StorageChangesManager } from './util/storage-changes'
import initSentry, { captureException } from './util/raven'
import {
    createServerStorage,
    createServerStorageManager,
} from './storage/server'
import createNotification from 'src/util/notifications'
import initStorex from './search/memex-storex'
import {
    createPersistentStorageManager,
    fillCopyTerms,
} from './storage/persistent-storage'
import { createServices } from './services'
import {
    createBackgroundModules,
    registerBackgroundModuleCollections,
    setupBackgroundModules,
} from './background-script/setup'
import analytics from './analytics'
import { AsyncMutex } from '@worldbrain/memex-common/ts/utils/async-mutex'
import { createServerSync } from './sync/server/setup'
import { GRAB_ALARM, setupPageVersions } from './page-versions/setup'
import { setupLocalCopies } from './sync/server/local-copies'
import { allowYoutubeRequests } from './util/allow-youtube-requests'
import type { PageVersionsBackground } from './page-versions/background'
import { listenForRedirects } from './page-indexing/background/redirect-listener'
import { setStorageMiddleware } from './storage/middleware'
import { setStorex } from './search/get-db'
import { createAuthServices } from './services/local-services'
import { createLocalBackendComposition } from './backend/local-composition'
import type { IndexedDbImplementation } from '@worldbrain/storex-backend-dexie'
import { setupOmnibar } from 'src/omnibar'
import { fetchPageData } from '@worldbrain/memex-common/ts/page-indexing/fetch-page-data'
import fetchAndExtractPdfContent from '@worldbrain/memex-common/ts/page-indexing/fetch-page-data/fetch-pdf-data.browser'
import { CloudflareImageSupportBackend } from '@worldbrain/memex-common/ts/image-support/backend'
import { normalizeUrl } from '@worldbrain/memex-common/ts/url-utils/normalize'

// This is here so the correct Service Worker `self` context is available. Maybe there's a better way to set this via tsconfig.
declare var self: ServiceWorkerGlobalScope & {
    IDBKeyRange: IndexedDbImplementation['range']
}

// Use native Chrome API for MV3 service worker
declare const chrome: any

// MV3 only delivers an event to listeners added while the worker script first
// runs, and the background modules are set up asynchronously, after that. So
// onInstalled is caught here and handed on to them. Listening later works only
// while startup is quick: slowed by a few seconds, the event is lost, and with
// it the whole first-install setup (tags off, default settings, templates,
// Inbox, onboarding). scripts/extension-install-smoke.mjs checks the result.
const installEvent = new Promise<chrome.runtime.InstalledDetails>((resolve) =>
    chrome.runtime.onInstalled.addListener(resolve),
)

// An alarm which wakes the worker is lost the same way, so is held here too.
let grabRound: (() => Promise<void>) | undefined
let grabAlarmPending = false
let grabRoundRunning = false

async function runGrabRound() {
    if (!grabRound) {
        grabAlarmPending = true
        return
    }
    if (grabRoundRunning) {
        grabAlarmPending = true
        return
    }
    grabAlarmPending = false
    grabRoundRunning = true
    try {
        await grabRound()
    } catch (err) {
        console.warn('Could not read saved pages', err)
    } finally {
        grabRoundRunning = false
        if (grabAlarmPending) {
            void runGrabRound()
        }
    }
}

chrome.alarms.onAlarm.addListener(({ name }) => {
    if (name === GRAB_ALARM) {
        void runGrabRound()
    }
})

async function main() {
    const rpcManager = setupRpcConnection({
        browserAPIs: chrome,
        sideName: 'background',
        role: 'background',
        paused: true,
    })

    const localStorageChangesManager = new StorageChangesManager({
        storage: chrome.storage,
    })
    initSentry({})

    void followWebAppAddress()
    void bridgeWebApp()
    const storageManager = initStorex()
    // Server-shaped modules reuse collection names such as `customLists`, with
    // different definitions. They need their own database, or they overwrite
    // the schema of the user's local one.
    const idbImplementation = {
        factory: self.indexedDB,
        range: self.IDBKeyRange,
    }
    const serverStorageManager = createServerStorageManager({
        idbImplementation,
    })
    const serverStorage = await createServerStorage(serverStorageManager, {
        autoPkType: 'string',
        skipApplicationLayer: true,
    })
    const persistentStorageManager = createPersistentStorageManager({
        idbImplementation,
    })
    // Each is only there once the background modules have been set up
    let pageVersions: PageVersionsBackground | undefined
    const localCopies = setupLocalCopies({
        getPageVersions: () => pageVersions,
        getPdfs: () => backgroundModules.pdfBg.local,
        getBackend: () => serverSync.backend,
        storage: chrome.storage,
        notify: createNotification,
    })
    const serverSync = createServerSync({
        getStorageManager: () => storageManager,
        getPersistentStorageManager: () => persistentStorageManager,
        getPersonalCloud: () => backgroundModules.personalCloud,
        getPdfs: () => backgroundModules.pdfBg.local,
        onPushed: () => void pageVersions?.uploadPending(),
        onCopiesChange: () => void localCopies.update(),
        keepServerCopies: localCopies.keepAll,
        onFeedChange: () => void copyFollowedLists(),
    })
    serverSync.backend.events.on(
        'fileUnavailable',
        ({ key, error }: { key: [string, string]; error: string }) =>
            localCopies.reportUnavailable({ assetId: key.join(':'), error }),
    )
    // One at a time, or two would each add what neither found there
    const copying = new AsyncMutex()
    const copyFollowedLists = () =>
        copying.run(async () => {
            const { pageActivityIndicator } = backgroundModules
            try {
                await pageActivityIndicator.syncFollowedLists()
                await pageActivityIndicator.syncFollowedListEntries()
                await joinInvitedLists()
            } catch (err) {
                captureException(err)
            }
        })
    // Those which an invitation lets one add to, as lists of one's own
    const joinInvitedLists = async () => {
        const access = await serverSync.auth.getAccess()
        if (!access) {
            return
        }
        for (const list of await followedSharedLists(serverSync.auth)) {
            if (
                list.creator !== access.userId &&
                list.role >= SharedListRoleID.AddOnly
            ) {
                await backgroundModules.customLists.joinList({
                    remoteId: list.id,
                    name: list.title,
                })
            }
        }
    }
    // Replies are on the user's server, for the web app and others to see
    Object.assign(
        serverStorage.modules.contentConversations,
        serverConversationMethods(serverSync.auth),
    )
    Object.assign(serverStorage.modules.contentSharing, {
        ...serverSharedNoteMethods(serverSync.auth),
        ...serverListKeyMethods(serverSync.auth),
    })
    Object.assign(
        serverStorage.modules.activityStreams,
        serverActivityStreamsStorage(serverSync.auth),
    )
    Object.assign(
        serverStorage.modules.users,
        serverUserMethods(() => serverSync.auth.getAccess()),
    )
    const authServices = createAuthServices({ auth: serverSync.auth })
    const services = createServices({
        serverStorage,
        authService: authServices.auth,
        activityStreams: serverActivityStreamsService(serverSync.auth),
    })

    const fetch = globalThis.fetch.bind(
        globalThis,
    ) as (typeof globalThis)['fetch']
    const fetchPDFData = async (url: string) =>
        fetchAndExtractPdfContent(url, {
            fetch,
            pdfJSWorkerSrc: chrome.runtime.getURL('/build/pdf.worker.js'),
        })
    const backendEnv =
        process.env.NODE_ENV === 'production' ? 'production' : 'staging'
    const localBackend = createLocalBackendComposition({
        personalCloudBackend: serverSync.backend,
        personalCloudMediaBackend: serverSync.mediaBackend,
        serverStorage,
        fetch,
        fetchPDFData,
        getCurrentUserId: async () =>
            (await authServices.auth.getCurrentUser())?.id ?? null,
        captureException,
    })

    // Followed lists are on the user's server, not among the device's own data
    Object.assign(
        localBackend.contentSharingBackend,
        serverFollowedListBackend(serverSync.auth),
    )

    await allowYoutubeRequests(chrome).catch(captureException)

    const backgroundModules = createBackgroundModules({
        onInstalled: {
            addListener: (listener) => void installEvent.then(listener),
        },
        manifestVersion: '3',
        authServices,
        services,
        serverStorage,
        analyticsManager: analytics,
        localStorageChangesManager,
        fetchPageData: async (url) =>
            fetchPageData({
                url,
                fetch,
                transformPageHTML,
                domParser: (html) => parseHTML(html).document,
                opts: { includePageContent: true, includeFavIcon: true },
            }).run(),
        fetchPDFData,
        fetch,
        browserAPIs: chrome,
        getServerAI: async () => {
            const access = await serverSync.auth.getAccess()
            return (
                access && {
                    url: `${access.client.server.url}/functions/v1/ai`,
                    headers: {
                        apikey: access.client.server.key,
                        Authorization: `Bearer ${access.token}`,
                    },
                }
            )
        },
        captureException,
        storageManager,
        persistentStorageManager,
        contentSharingBackend: localBackend.contentSharingBackend,
        personalCloudBackend: localBackend.personalCloudBackend,
        pdfUploads: serverSync.pdfUploads,
        searchServerPages: serverSync.searchPages,
        // The server's device IDs are UUIDs
        createDeviceId: async () => crypto.randomUUID(),
        personalCloudMediaBackend: localBackend.personalCloudMediaBackend,
        pdfUploadTokenService: localBackend.pdfUploadTokenService,
        imageSupportBackend: new CloudflareImageSupportBackend({
            env: backendEnv,
        }),
        backendEnv,
    })
    authServices.auth.events.on('changed', ({ user }) => {
        backgroundModules.search.clearServerMatches()
        if (!user) {
            serverSync.backend.stopListening()
        }
    })
    authServices.auth.events.on('loginSuccess', () => {
        backgroundModules.personalCloud.invokeSyncDownload()
    })

    registerBackgroundModuleCollections({
        storageManager,
        persistentStorageManager,
        backgroundModules,
    })
    const { setStorageLoggingEnabled } = setStorageMiddleware(
        storageManager,
        backgroundModules,
    )

    await storageManager.finishInitialization()
    await persistentStorageManager.finishInitialization()
    try {
        await fillCopyTerms(persistentStorageManager, chrome.storage.local)
    } catch (err) {
        console.error('Could not index the words of page copies', err)
        throw new Error('Could not index the words of page copies')
    }

    const copies = setupPageVersions({
        auth: serverSync.auth,
        isHeld: async () => !!(await serverSync.backend.otherAccount()),
        pages: backgroundModules.pages,
        askModel: backgroundModules.summarizeBG.ask,
        // The dot of the Notifications item, cleared by opening it
        notify: () => backgroundModules.activityIndicator.markUnseen(),
    })
    pageVersions = copies.pageVersions
    grabRound = copies.grabRound
    if (grabAlarmPending) {
        void runGrabRound()
    }
    // A saved page which has moved is still that page at its new address
    listenForRedirects(chrome.webNavigation, (from, to) =>
        backgroundModules.pages.recordRedirect(from, to),
    )

    await setupBackgroundModules(backgroundModules, storageManager, chrome)
    // After the engine and the account screens have started listening
    await serverSync.auth.announce()
    // Versions taken while offline or signed out
    void pageVersions.uploadPending()
    void localCopies.update()
    // For copies that missed the install event (see installEvent above)
    await backgroundModules.bgScript.ensureInstallTimestamp()
    await backgroundModules.bgScript.ensureInstallDefaults()

    setStorex(storageManager)
    setupOmnibar({
        browserAPIs: chrome,
        bgModules: backgroundModules,
    })

    setupRemoteFunctionsImplementations({
        auth: backgroundModules.auth.remoteFunctions,
        analytics: backgroundModules.analytics.remoteFunctions,
        // Called as plain functions, so each must be bound to its service
        subscription: {
            getCheckoutLink: (options) =>
                backgroundModules.auth.subscriptionService.getCheckoutLink(
                    options,
                ),
            getManageLink: (options) =>
                backgroundModules.auth.subscriptionService.getManageLink(
                    options,
                ),
            getCurrentUserClaims: () =>
                backgroundModules.auth.subscriptionService.getCurrentUserClaims(),
        },
        notifications: { create: createNotification } as any,
        bookmarks: backgroundModules.bookmarks.remoteFunctions,
        featuresBeta: backgroundModules.featuresBeta,
        tags: backgroundModules.tags.remoteFunctions,
        collections: backgroundModules.customLists.remoteFunctions,
        readablePageArchives: backgroundModules.readable.remoteFunctions,
        copyPaster: backgroundModules.copyPaster.remoteFunctions,
        contentSharing: backgroundModules.contentSharing.remoteFunctions,
        personalCloud: backgroundModules.personalCloud.remoteFunctions,
        pageActivityIndicator:
            backgroundModules.pageActivityIndicator.remoteFunctions,
        pdf: backgroundModules.pdfBg.remoteFunctions,
        analyticsBG: backgroundModules.analyticsBG,
        pageVersions: pageVersions.remoteFunctions,
        serverSync: serverSync.remoteFunctions,
        consumptionProgress:
            backgroundModules.consumptionProgress.remoteFunctions,
    })

    rpcManager.unpause()

    globalThis['bgServices'] = services
    globalThis['storageMan'] = storageManager
    globalThis['bgModules'] = backgroundModules
    globalThis['serverStorage'] = serverStorage
    globalThis['persistentStorageManager'] = persistentStorageManager
    globalThis['setStorageLoggingEnabled'] = setStorageLoggingEnabled
    globalThis['normalizeUrl'] = normalizeUrl
}

main().catch((err) => {
    captureException(err)
    throw err
})
