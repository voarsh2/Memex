import { parseHTML } from 'linkedom/worker'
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
import { createPersistentStorageManager } from './storage/persistent-storage'
import { createServices } from './services'
import {
    createBackgroundModules,
    registerBackgroundModuleCollections,
    setupBackgroundModules,
} from './background-script/setup'
import analytics from './analytics'
import { setStorageMiddleware } from './storage/middleware'
import { setStorex } from './search/get-db'
import { createAuthServices } from './services/local-services'
import { createLocalBackendComposition } from './backend/local-composition'
import { createLocalCentralSyncRuntime } from './sync/central-sync'
import type {
    DexieStorageBackend,
    IndexedDbImplementation,
} from '@worldbrain/storex-backend-dexie'
import { addChangeLogMiddleware } from './sync/local-change-log/middleware'
import { DexieChangeLogOutbox } from './sync/local-change-log/outbox'
import { WATCHED_COLLECTIONS } from './storage/constants'
import { setupOmnibar } from 'src/omnibar'
import { fetchPageData } from '@worldbrain/memex-common/ts/page-indexing/fetch-page-data'
import fetchAndExtractPdfContent from '@worldbrain/memex-common/ts/page-indexing/fetch-page-data/fetch-pdf-data.browser'
import { CloudflareImageSupportBackend } from '@worldbrain/memex-common/ts/image-support/backend'
import { SharedListRoleID } from '@worldbrain/memex-common/ts/content-sharing/types'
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
    const authServices = createAuthServices({
        backend: 'memory',
    })
    const services = createServices({
        serverStorage,
        authService: authServices.auth,
    })

    const fetch = globalThis.fetch.bind(
        globalThis,
    ) as (typeof globalThis)['fetch']
    const localBackend = createLocalBackendComposition({
        serverStorage,
        fetch,
        fetchPDFData: async (url) =>
            fetchAndExtractPdfContent(url, {
                fetch,
                pdfJSWorkerSrc: chrome.runtime.getURL('/build/pdf.worker.js'),
            }),
        getCurrentUserId: async () =>
            (await authServices.auth.getCurrentUser())?.id ?? null,
        captureException,
    })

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
        fetchPDFData: async (url) =>
            fetchAndExtractPdfContent(url, {
                fetch,
                pdfJSWorkerSrc: chrome.runtime.getURL('/build/pdf.worker.js'),
            }),
        fetch,
        browserAPIs: chrome,
        captureException,
        storageManager,
        persistentStorageManager,
        contentSharingBackend: localBackend.contentSharingBackend,
        personalCloudBackend: localBackend.personalCloudBackend,
        personalCloudMediaBackend: localBackend.personalCloudMediaBackend,
        pdfUploadTokenService: localBackend.pdfUploadTokenService,
        imageSupportBackend: new CloudflareImageSupportBackend({
            env:
                process.env.NODE_ENV === 'production'
                    ? 'production'
                    : 'staging',
        }),
        backendEnv:
            process.env.NODE_ENV === 'production' ? 'production' : 'staging',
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

    // The Dexie instance only exists once the registry has been initialized
    const getDexie = () =>
        (storageManager.backend as DexieStorageBackend).dexieInstance
    addChangeLogMiddleware(getDexie(), {
        trackedCollections: WATCHED_COLLECTIONS,
    })
    const centralSync = createLocalCentralSyncRuntime(
        new DexieChangeLogOutbox(getDexie),
    )

    await setupBackgroundModules(backgroundModules, storageManager, chrome)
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
        subscription: {
            getCheckoutLink:
                backgroundModules.auth.subscriptionService.getCheckoutLink,
            getManageLink:
                backgroundModules.auth.subscriptionService.getManageLink,
            getCurrentUserClaims:
                backgroundModules.auth.subscriptionService.getCurrentUserClaims,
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
    })

    rpcManager.unpause()

    globalThis['bgServices'] = services
    globalThis['storageMan'] = storageManager
    globalThis['bgModules'] = backgroundModules
    globalThis['serverStorage'] = serverStorage
    globalThis['persistentStorageManager'] = persistentStorageManager
    globalThis['setStorageLoggingEnabled'] = setStorageLoggingEnabled
    globalThis['centralSync'] = centralSync
    globalThis['normalizeUrl'] = normalizeUrl
}

main().catch((err) => {
    captureException(err)
    throw err
})
