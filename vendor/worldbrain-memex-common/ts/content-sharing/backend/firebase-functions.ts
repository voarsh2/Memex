import type firebaseModule from 'firebase-admin'
import type {
    FunctionsConfigGetter,
    RequiredFunctionV2Modules,
} from '../../firebase-backend/types'
import { serviceMethodsAsFunctions } from '../../firebase-backend/services/server'

export function contentSharingFunctions(options: {
    firebase: typeof firebaseModule
    getConfig: FunctionsConfigGetter
    functions: RequiredFunctionV2Modules
}) {
    const isProd = process.env.GCLOUD_PROJECT === 'worldbrain-1057'

    return serviceMethodsAsFunctions({
        ...options,
        serviceName: 'contentSharing',
        methodNames: [
            ['processListKey'],
            [
                'loadCollectionDetails',
                {
                    concurrency: 60,
                    minInstances: isProd ? 1 : 0,
                },
            ],
            ['loadCollectionDetailsPage'],
            [
                'loadAnnotationsWithThreads',
                {
                    concurrency: 60,
                    minInstances: isProd ? 1 : 0,
                },
            ],
            [
                'loadAnnotationReplies',
                {
                    concurrency: 60,
                    minInstances: isProd ? 1 : 0,
                },
            ],
            ['createListEmailInvite'],
            ['deleteListEmailInvite'],
            ['acceptListEmailInvite'],
            ['loadListEmailInvites'],
            ['loadEntriesForLists'],
            ['addRemoteUrlsToList'],
            ['loadUserFollowedLists'],
            ['loadLocalDataForListEntry'],
            ['loadPageAnnotationRefsForLists'],
            [
                'createPageLink',
                {
                    concurrency: 60,
                    minInstances: isProd ? 1 : 0,
                },
            ],
        ],
    })
}

//
