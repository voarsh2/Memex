import type * as adminModule from 'firebase-admin'
import type * as functionsV1Module from 'firebase-functions/v1'

import { activityStreamFunctions } from '../activity-streams/services/firebase-functions/server'
import { contentSharingFunctions } from '../content-sharing/backend/firebase-functions'
import { personalCloudFunctions } from '../personal-cloud/service/firebase-functions'
import {
    publicApiHttpFunction,
    publicApiServiceFunctions,
} from '../public-api/firebase-functions'

import { runningInEmulator } from './constants'
import { createFirestoreTriggers } from './setup'

import { authFunctions } from './auth'
import { subscriptionFunctions } from './subscriptions'
import { addToLoopsOnSignUp } from './user'
import { scheduledFirestoreExport } from './backup'
import { uninstallAnalyticsFunctions } from './analytics'
import { registerBetaUserCall } from './beta'
import { createServerApplicationLayerAsFunction } from './app-layer/server'
import { analyticsFunctions } from '../analytics/firebase-functions'
import { captureException } from './sentry'
import { socialPreviewFunctions } from './social-previews'
import { setupFunctionsConfig as setupFunctionsConfigGetter } from './config-params'
import type {
    RequiredFunctionParamsModules,
    RequiredFunctionV2Modules,
} from './types'
import {
    pdfUploadsHttpFunction,
    pdfUploadsServiceFunctions,
} from '../pdf/uploads/firebase-functions'
import { validateiOSIAPTransaction } from '../walky-talky/iap-transaction-validation'
import { bskyFunctions } from './bsky'

export function main(
    admin: typeof adminModule,
    functionsV1: typeof functionsV1Module,
    functionsV2: RequiredFunctionV2Modules,
    functionParams: RequiredFunctionParamsModules,
) {
    admin.initializeApp(
        runningInEmulator
            ? {
                  credential: admin.credential.applicationDefault(),
                  databaseURL: 'https://worldbrain-staging.firebaseio.com',
                  projectId: 'worldbrain-staging',
              }
            : undefined,
    )

    const getConfig = setupFunctionsConfigGetter(functionParams)

    const v2Functions = {
        bsky: bskyFunctions({
            firebase: admin,
            functions: functionsV2,
            getConfig,
        }),
        ...authFunctions({
            firebase: admin,
            functions: functionsV2,
        }),
        applicationLayer: createServerApplicationLayerAsFunction({
            firebase: admin,
            getConfig: getConfig,
            functions: functionsV2,
        }),
        ...subscriptionFunctions(admin, functionsV2, getConfig),
        ...uninstallAnalyticsFunctions(functionsV2, getConfig),
        ...socialPreviewFunctions({
            firebase: admin,
            functions: functionsV2,
            captureException,
            getConfig,
        }),
        registerBetaUser: registerBetaUserCall(admin, functionsV2, getConfig),
        activityStreams: activityStreamFunctions({
            firebase: admin,
            getConfig: getConfig,
            functions: functionsV2,
        }),
        contentSharing: contentSharingFunctions({
            firebase: admin,
            getConfig: getConfig,
            functions: functionsV2,
        }),
        personalCloud: personalCloudFunctions({
            firebase: admin,
            getConfig: getConfig,
            functions: functionsV2,
        }),
        publicApi: publicApiServiceFunctions({
            firebase: admin,
            getConfig: getConfig,
            functions: functionsV2,
        }),
        publicApiHttp: publicApiHttpFunction({
            firebase: admin,
            getConfig: getConfig,
            functions: functionsV2,
        }),
        pdfUploads: pdfUploadsServiceFunctions({
            firebase: admin,
            getConfig: getConfig,
            functions: functionsV2,
        }),
        pdfUploadsHttp: pdfUploadsHttpFunction({
            firebase: admin,
            getConfig: getConfig,
            functions: functionsV2,
        }),
        triggers: createFirestoreTriggers({
            firebase: admin,
            functions: functionsV2,
            getConfig: getConfig,
        }),
        validateiOSIAPTransaction: validateiOSIAPTransaction({
            firebase: admin,
            functions: functionsV2,
            getConfig: getConfig,
        }),
        validateiOSIAPTransaction_local: validateiOSIAPTransaction({
            firebase: admin,
            functions: functionsV2,
            getConfig: getConfig,
            forXCode: true,
        }),
    }

    return { ...v1Functions, ...v2Functions }
}
