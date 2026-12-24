import type firebaseModule from 'firebase-admin'
import type {
    FunctionsConfigGetter,
    RequiredFunctionV2Modules,
} from '../../../firebase-backend/types'
import { serviceMethodsAsFunctions } from '../../../firebase-backend/services/server'

export function activityStreamFunctions(options: {
    firebase: typeof firebaseModule
    getConfig: FunctionsConfigGetter
    functions: RequiredFunctionV2Modules
}) {
    const isProd = process.env.GCLOUD_PROJECT === 'worldbrain-1057'

    return serviceMethodsAsFunctions({
        ...options,
        serviceName: 'activityStreams',
        methodNames: [
            ['addActivity'],
            ['followEntity'],
            ['unfollowEntity'],
            ['getHomeFeedInfo'],
            [
                'getHomeFeedActivities',
                {
                    concurrency: 80,
                    minInstances: isProd ? 1 : 0,
                },
            ],
            ['getRawFeedActivitiesForDebug'],
        ],
    })
}
