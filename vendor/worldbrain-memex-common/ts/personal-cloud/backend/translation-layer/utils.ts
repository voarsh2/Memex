import { extractUrlParts } from '../../../url-utils/extract-parts'
import type {
    PersonalContentMetadata,
    PersonalContentLocator,
    PersonalAnnotation,
    PersonalAnnotationSelector,
} from '../../../web-interface/types/storex-generated/personal-cloud'
import type { Page } from '../../../types/core-data-types/client'
import type { TranslationLayerDependencies } from '../types'
import { PAGE_FETCH_DATA_FLAG } from '../../../page-indexing/constants'

export const extractIdFromAnnotationUrl = (
    annotationUrl: string,
): string | null => annotationUrl.split('#')[1] ?? null

export const constructAnnotationUrl = (
    annotationUrl: string,
    id: string,
): string =>
    (annotationUrl.endsWith('/') ? annotationUrl : `${annotationUrl}/`) +
    `#${id}`

export function constructPageFromRemote(
    metadata: PersonalContentMetadata,
    locator: PersonalContentLocator,
): Page {
    const urlParts = extractUrlParts(locator.originalLocation)

    return {
        url: locator.location,
        fullUrl: locator.originalLocation,
        domain: urlParts.domain,
        hostname: urlParts.hostname,
        fullTitle: metadata.title ?? undefined,
        text: '',
        lang: metadata.lang ?? undefined,
        canonicalUrl: metadata.canonicalUrl,
    }
}

export function constructAnnotationFromRemote(
    annotation: PersonalAnnotation,
    { title }: PersonalContentMetadata,
    { location }: PersonalContentLocator,
    annotationSelector?: PersonalAnnotationSelector,
) {
    return {
        url: constructAnnotationUrl(location, annotation.localId),
        pageTitle: title,
        pageUrl: location,
        body: annotation.body ?? undefined,
        comment: annotation.comment ?? undefined,
        color: annotation.color ?? undefined,
        selector: annotationSelector?.selector,
        lastEdited: annotation.updatedWhen,
        createdWhen: annotation.createdWhen,
    }
}

export type InitSqlUsageParams = Pick<
    TranslationLayerDependencies,
    | 'useSql'
    | 'storageManager'
    | 'getSqlStorageMananager'
    | 'userId'
    | 'firebaseUserId'
    | 'deviceId'
    | 'firebaseDeviceId'
>
export async function initSqlUsage(params: InitSqlUsageParams) {
    if (!params.getSqlStorageMananager) {
        return
    }
    params.useSql = true // TODO: detect from Firestore whether this is needed

    params.firebaseUserId = params.userId
    params.userId = await ensureSqlMirrorObject(
        params,
        'user',
        params.userId,
        null,
    )
    if (params.deviceId) {
        params.firebaseDeviceId = params.deviceId
        params.deviceId = await ensureSqlMirrorObject(
            params,
            'personalDeviceInfo',
            params.deviceId,
            params.firebaseUserId,
        )
    }
}

async function ensureSqlMirrorObject(
    params: Pick<
        TranslationLayerDependencies,
        'userId' | 'storageManager' | 'getSqlStorageMananager'
    >,
    collection: string,
    firebaseId: string | number,
    firebaseUserId: number | string | null | undefined,
) {
    const sqlStorageManager = await params.getSqlStorageMananager!()
    const exsitingObject = await sqlStorageManager.operation(
        'findObject',
        collection,
        {
            firebaseId,
            ...(firebaseUserId ? { user: params.userId } : {}),
        },
    )
    if (exsitingObject) {
        return exsitingObject.id
    }

    const firebaseObject = await params.storageManager.operation(
        'findObject',
        collection,
        {
            id: firebaseId,
            ...(firebaseUserId ? { user: firebaseUserId } : {}),
        },
    )
    if (firebaseObject) {
        delete firebaseObject.id
        delete firebaseObject.user
    }
    const { object } = await sqlStorageManager.operation(
        'createObject',
        collection,
        {
            firebaseId,
            ...firebaseObject,
            ...(firebaseUserId ? { user: params.userId } : {}),
        },
    )
    return object.id
}

export function doesPageRequireTitleFetching(page: Page): boolean {
    const isTitleDataMissing =
        !page.fullTitle ||
        page.fullTitle === page.url ||
        page.fullTitle === page.fullUrl
    return (
        isTitleDataMissing ||
        (page.domain === 'youtube.com' && page.fullTitle === 'YouTube') ||
        page.domain === 'twitter.com' ||
        page.domain === 'x.com'
        // NOTE: old twitter-specific condition - now replaced by much broader `isTitleDataMissing` condition
        // (isTitleDataMissing &&
        //     page.domain === 'twitter.com' &&
        //     TWITTER_STATUS_URL_PATTERN.test(page.url))
    )
}

export function doesPageRequireTextFetching(page: Page): boolean {
    return page.text === PAGE_FETCH_DATA_FLAG
}
