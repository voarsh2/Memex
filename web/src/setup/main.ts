import { createBrowserHistory } from 'history'
import debounce from 'lodash/debounce'
import firebase from 'firebase/compat/app'
import 'firebase/compat/auth'
import 'firebase/compat/database'
import 'firebase/compat/functions'
import 'firebase/compat/firestore'
import { getUiMountpoint, getDefaultUiRunner } from '../main-ui'
import { createServices } from '../services'
import { MainProgramOptions, MainProgramSetup } from './types'
import { createStorage } from '../storage'
import { loadServerAddress } from '../services/server/config'
import { getReplayOptionsFromQueryParams } from '../services/scenarios'
import { MemoryLocalStorage } from '../utils/web-storage'
import { RouteName } from '../routes'
import { createYoutubeServiceOptions } from '@worldbrain/memex-common/ts/services/youtube/library'
import type { GenerateServerID } from '@worldbrain/memex-common/ts/content-sharing/service/types'
import { normalizeUrl } from '@worldbrain/memex-common/ts/url-utils/normalize'

export async function mainProgram(
    options: MainProgramOptions,
): Promise<MainProgramSetup> {
    if (
        options.backend === 'firebase' ||
        options.backend === 'firebase-emulator'
    ) {
        firebase.initializeApp({
            apiKey: process.env.REACT_APP_FIREBASE_API_KEY,
            authDomain: process.env.REACT_APP_FIREBASE_AUTH_DOMAIN,
            databaseURL: process.env.REACT_APP_FIREBASE_DATABSE_URL,
            projectId: process.env.REACT_APP_FIREBASE_PROJECT_ID,
            messagingSenderId:
                process.env.REACT_APP_FIREBASE_MESSAGING_SENDER_ID,
            appId: process.env.REACT_APP_FIREBASE_APP_ID,
            measurementId: process.env.REACT_APP_FIREBASE_MEASUREMENT_ID,
        })
    }

    const history = options.history || createBrowserHistory()

    const uiMountPoint = !options.domUnavailable
        ? getUiMountpoint(options.mountPoint)
        : undefined

    const generateServerId: GenerateServerID = (collectionName) =>
        crypto.randomUUID()

    const storage = await createStorage(options)
    // Example scenarios run on their own data, not on a server's
    const server = options.queryParams.scenario
        ? null
        : await loadServerAddress()
    const services = createServices({
        ...options,
        server,
        fetch,
        firebase,
        queryParams: options.queryParams,
        history,
        storage,
        uiMountPoint,
        generateServerId,
        fixtureFetcher: options.fixtureFetcher,
        clipboard: options.clipboard ?? navigator.clipboard,
        // Reading PDFs here needs Node, so is not offered in the browser
        fetchPDFData: undefined,
        localStorage:
            options.backend.indexOf('memory') === 0
                ? new MemoryLocalStorage()
                : localStorage,
        youtubeOptions: options.youtubeOptions ?? createYoutubeServiceOptions(),
    })

    if (!options.domUnavailable) {
        window.addEventListener(
            'resize',
            debounce(() => {
                services.device.processRootResize()
            }, 200),
        )
    }

    const scenarioIdentifier =
        services.scenarios && options.queryParams.scenario
    if (scenarioIdentifier) {
        await services.scenarios.loadScenarioFixture(scenarioIdentifier)
    }
    if (options.queryParams.scenario && options.navigateToScenarioStart) {
        const scenario = services.scenarios.findScenario(
            options.queryParams.scenario,
        )
        let startUrlPath = services.router.getUrl(
            scenario.startRoute.route as RouteName,
            scenario.startRoute.params,
        )
        if (scenario.startRoute.query) {
            startUrlPath += '?'
            startUrlPath += Object.entries(scenario.startRoute.query)
                .map(([key, value]) => `${key}=${encodeURIComponent(value)}`)
                .join('&')
        }
        history.replace(startUrlPath)
    }
    if (scenarioIdentifier) {
        await services.scenarios.startScenarioReplay(
            scenarioIdentifier,
            getReplayOptionsFromQueryParams(options.queryParams),
        )
    }

    const uiRunner = uiMountPoint
        ? getDefaultUiRunner({ mountPoint: uiMountPoint })
        : options.uiRunner
    if (!uiRunner) {
        throw new Error(
            `Detected DOM is unavailable, but no UI runner was given`,
        )
    }

    let uiRunning = false
    const runUi = async () => {
        if (uiRunning) {
            return
        }
        uiRunning = true
        return uiRunner({
            services,
            storage,
            history,
            generateServerId,
            imageSupport: options.imageSupport,
            getRootElement: () => {
                if (!uiMountPoint) {
                    throw new Error(
                        `Tried to get root element, but no UI mount point was given`,
                    )
                }
                return uiMountPoint as HTMLElement
            },
        })
    }
    if (!options.dontRunUi) {
        await runUi()
    }
    return {
        storage,
        services,
        stepWalkthrough:
            services.scenarios &&
            (async () => {
                await services.scenarios?.stepWalkthrough?.()
            }),
        runUi,
        imageSupport: options.imageSupport,
    }
}
