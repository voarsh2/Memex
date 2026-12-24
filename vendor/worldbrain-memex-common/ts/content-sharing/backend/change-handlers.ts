import chunk from 'lodash/chunk'
import keyBy from 'lodash/keyBy'
import pick from 'lodash/pick'
import type { OperationBatch } from '@worldbrain/storex/ts'
import type { AutoPk, IdField } from '../../storage/types'
import type { UserReference } from '../../web-interface/types/users'
import type { SharedPageInfo } from '../../web-interface/types/storex-generated/content-sharing'
import type {
    PersonalList,
    PersonalListShare,
    PersonalAnnotation,
    PersonalListEntry,
    PersonalContentMetadata,
    PersonalContentLocator,
    PersonalAnnotationSelector,
    PersonalAnnotationShare,
    PersonalAnnotationPrivacyLevel,
    PersonalAnnotationListEntry,
    PersonalListDescription,
    PersonalListTree,
} from '../../web-interface/types/storex-generated/personal-cloud'
import type {
    PersonalListReference,
    PersonalAnnotationReference,
} from '../../personal-cloud/types'
import {
    LocationSchemeType,
    FingerprintSchemeType,
    ContentLocatorType,
} from '../../personal-cloud/storage/types'
import type { UploadStorageUtils } from '../../personal-cloud/backend/translation-layer/storage-utils'
import type { AddSharedListEntriesAction } from '../client-storage/types'
import type {
    SharedListReference,
    SharedAnnotationReference,
    SharedListEntryReference,
} from '../types'
import { maybeInt } from '../../utils/conversion'
import { AnnotationPrivacyLevels } from '../../annotations/types'
import type { AutoPkStorageReference } from '../../storage/references'
import {
    buildMaterializedPath,
    extractMaterializedPathIds,
    setCloudflareListTimestamp,
} from '../utils'
import { ROOT_NODE_PARENT_ID } from '../tree-utils'
import type { UploadTranslationLayerDependencies } from '../../personal-cloud/backend/types'

export interface ContentSharingHandlerDependencies extends UploadTranslationLayerDependencies {
    storageUtils: UploadStorageUtils
    userReference: UserReference
}

export interface CreatedAnnotationShareDependencies {
    normalizedPageUrl: string
    personalContentMetadata: PersonalContentMetadata & IdField
    personalAnnotationSelector?: PersonalAnnotationSelector
    personalAnnotation: PersonalAnnotation & { id: AutoPk }
    annotationShare: Pick<
        PersonalAnnotationShare,
        'remoteId' | 'excludeFromLists'
    >
}

export async function processCreatedListShare(
    params: ContentSharingHandlerDependencies & {
        personalListReference: PersonalListReference
        personalList: PersonalList & { id: string | number }
        listShare: Pick<PersonalListShare, 'remoteId' | 'private'>
        listDescription?: Pick<PersonalListDescription, 'description'>
    },
) {
    const existingList =
        await params.storageModules.contentSharing.getListByReference({
            type: 'shared-list-reference',
            id: maybeInt(params.listShare.remoteId),
        })
    if (existingList) {
        console.warn(
            `Tried to share new list with already existing ID '${params.listShare.remoteId}' for user '${params.userReference.id}'`,
        )
        return
    }
    const sharedListReference =
        await params.storageModules.contentSharing.createSharedList({
            listReference: {
                type: 'shared-list-reference',
                id:
                    params.autoPkType === 'string'
                        ? params.listShare?.remoteId
                        : maybeInt(params.listShare.remoteId),
            },
            listData: {
                type: params.personalList.type ?? null,
                title: params.personalList.name,
                description: params.listDescription?.description,
                private: params.listShare.private ?? false,
            },
            userReference: params.userReference,
        })
    if (params.personalList.type !== 'page-link') {
        await _shareListEntries({
            ...params,
            sharedListReference,
        })
    }
}

export async function processModifiedPage(
    params: ContentSharingHandlerDependencies & {
        oldValue: Pick<PersonalContentMetadata, 'title'> & IdField
        newValue: Pick<PersonalContentMetadata, 'title'>
        normalizedPageUrl: string
    },
) {
    if (params.oldValue.title === params.newValue.title) {
        return
    }
    const existingPageInfo =
        await params.storageModules.contentSharing.getPageInfoByCreatorAndUrl({
            creatorReference: params.userReference,
            normalizedUrl: params.normalizedPageUrl,
        })
    if (!existingPageInfo) {
        return
    }

    await params.storageModules.contentSharing.updatePageInfoTitle({
        pageInfo: {
            id: existingPageInfo.reference.id,
            fullTitle: params.newValue.title,
        },
    })

    // SharedListEntry also contains a title field which needs updating
    const sharedListEntries =
        await params.storageModules.contentSharing.getUserListEntriesForUrl({
            creatorReference: params.userReference,
            normalizedUrl: params.normalizedPageUrl,
        })
    if (!sharedListEntries.length) {
        return
    }
    for (const entry of sharedListEntries) {
        await params.storageModules.contentSharing.updateListEntryTitle({
            listEntry: {
                id: entry.reference.id,
                entryTitle: params.newValue.title,
            },
        })
    }
    const sharedListsToUpdateTimestamp = new Set(
        sharedListEntries.map((entry) => entry.sharedList),
    )
    const timestamp = params.getNow()
    await Promise.all(
        [...sharedListsToUpdateTimestamp].map((ref) =>
            setCloudflareListTimestamp(
                {
                    sharedList: ref.id,
                    timestamp,
                },
                params,
            ),
        ),
    )
}

export async function processModifiedListShare(
    params: ContentSharingHandlerDependencies & {
        oldValue: Pick<PersonalListShare, 'private'> & IdField
        newValue: Pick<PersonalListShare, 'private' | 'remoteId'>
    },
) {
    const listReference: SharedListReference = {
        type: 'shared-list-reference',
        id: maybeInt(params.newValue.remoteId),
    }
    const sharedList =
        await params.storageModules.contentSharing.getListByReference(
            listReference,
        )

    if (
        params.oldValue.private !== params.newValue.private &&
        sharedList.creator.id === params.userReference.id
    ) {
        await params.storageModules.contentSharing.updateListPrivacy(
            listReference,
            params.newValue.private,
        )
    }
}

export async function processDeletedListShare(
    params: ContentSharingHandlerDependencies & {},
) {}

export async function processModifiedList(
    params: ContentSharingHandlerDependencies & {
        personalListReference: PersonalListReference
        personalList: Pick<PersonalList, 'name'>
    },
) {
    const sharedListReference =
        await _getSharedListReferenceForPersonalList(params)
    if (!sharedListReference) {
        return
    }
    await params.storageModules.contentSharing.updateListTitle(
        sharedListReference,
        params.personalList.name,
    )
}

export async function processDeletedList(
    params: ContentSharingHandlerDependencies & {
        personalListReference: PersonalListReference
    },
): Promise<{
    /**
     * This flag is used to allow the translation layer to decide whether or not to delete the `personalList`.
     * It should happen in the case of a local-only list. Though shared lists will get their `personalList`
     * records deleted in the SharedListDeleteAction create hook, along with everything else.
     */
    wasLocalOnlyList: boolean
}> {
    const sharedListReference =
        await _getSharedListReferenceForPersonalList(params)
    if (!sharedListReference) {
        return { wasLocalOnlyList: true }
    }
    await params.storageModules.contentSharing.deleteListByReference(
        sharedListReference,
    )
    return { wasLocalOnlyList: false }
}

export async function processMoveListTree(
    params: ContentSharingHandlerDependencies & {
        rootPersonalListReference: PersonalListReference
        parentPersonalListReference: PersonalListReference | null
    },
) {
    const rootShare = await params.storageUtils.findOne<PersonalListShare>(
        'personalListShare',
        { personalList: params.rootPersonalListReference.id },
    )
    const parentShare =
        params.parentPersonalListReference != null
            ? await params.storageUtils.findOne<PersonalListShare>(
                  'personalListShare',
                  { personalList: params.parentPersonalListReference.id },
              )
            : null

    await params.storageModules.contentSharing.moveSharedListTree({
        listReference: {
            type: 'shared-list-reference',
            id: rootShare.remoteId,
        },
        parentListReference: parentShare
            ? {
                  type: 'shared-list-reference',
                  id: parentShare.remoteId,
              }
            : null,
        userReference: params.userReference,
        now: params.storageUtils.deps.getNow(),
    })
}

export async function processCreatedListTree(
    params: ContentSharingHandlerDependencies & {
        personalListTree: Pick<PersonalListTree, 'order' | 'path'> & {
            personalList: AutoPk | null
            linkTarget: AutoPk | null
            parentListId?: AutoPk
        }
    },
) {
    const assocPersonalListId =
        params.personalListTree.personalList ??
        params.personalListTree.linkTarget
    const isLink = assocPersonalListId === params.personalListTree.linkTarget
    // Grab all other PersonalListShares assoc with this PersonalListTree to derive SharedList ID path (ancestors) and other refs
    const personalPathIds = !params.personalListTree.path
        ? []
        : extractMaterializedPathIds(
              params.personalListTree.path,
              process.env.NODE_ENV === 'test' &&
                  process.env.TEST_SERVER_STORAGE !== 'firebase-emulator'
                  ? 'number'
                  : 'string',
          )
    const listShares = await params.storageUtils.findMany<
        PersonalListShare & { personalList: AutoPk }
    >('personalListShare', {
        personalList: {
            $in: [...personalPathIds, assocPersonalListId],
        },
    })
    let path: string
    let listReference: SharedListReference
    let parentListReference: SharedListReference
    const sharedIdByPersonalIds = new Map<AutoPk, AutoPk>()
    for (const share of listShares) {
        if (share.personalList === assocPersonalListId) {
            listReference = {
                type: 'shared-list-reference',
                id: share.remoteId,
            }
            if (!isLink) {
                continue
            }
        }

        if (share.personalList === params.personalListTree.parentListId) {
            parentListReference = {
                type: 'shared-list-reference',
                id: share.remoteId,
            }
        }
        sharedIdByPersonalIds.set(share.personalList, share.remoteId)
    }

    if (!listReference) {
        throw new Error(
            `Could not find associated sharedList referenced by personalListTree record: ${params.personalListTree}`,
        )
    }
    if (
        !parentListReference &&
        params.personalListTree.parentListId !== ROOT_NODE_PARENT_ID
    ) {
        throw new Error(
            `Could not find associated parent sharedList referenced by personalListTree record: ${params.personalListTree}`,
        )
    }
    // Build ShareListTree path from found ancestor SharedList IDs
    if (sharedIdByPersonalIds.size) {
        path = buildMaterializedPath(
            ...personalPathIds.map((personalId) =>
                sharedIdByPersonalIds.get(personalId),
            ),
        )
    }

    await params.storageModules.contentSharing.createSharedListTree({
        userReference: params.userReference,
        parentListReference,
        listReference,
        isLink,
        data: {
            order: params.personalListTree.order,
            path,
        },
    })
}

export async function processModifiedListTree(
    params: ContentSharingHandlerDependencies & {
        personalListTree: Pick<PersonalListTree, 'order' | 'updatedWhen'> & {
            personalList: AutoPk | null
            linkTarget: AutoPk | null
        }
    },
) {
    const listShare = await params.storageUtils.findOne<
        PersonalListShare & { personalList: AutoPk }
    >('personalListShare', {
        personalList:
            params.personalListTree.personalList ??
            params.personalListTree.linkTarget,
    })
    await params.storageModules.contentSharing.updateSharedListTreeOrder({
        listReference: {
            type: 'shared-list-reference',
            id: listShare.remoteId,
        },
        order: params.personalListTree.order,
        updatedWhen: params.personalListTree.updatedWhen,
    })
}

export async function processDeletedListTree(
    params: ContentSharingHandlerDependencies & {
        personalListShares: Array<PersonalListShare & { user: AutoPk }>
    },
) {
    if (params.personalListShares.length === 0) {
        return
    }

    const userId = params.personalListShares[0].user
    const sharedListIds = params.personalListShares.map(
        (share) => share.remoteId,
    )

    // Note we gotta specify doc ID for deletes in Firestore, thus why we're looking up everything first then doing a batch delete
    type _GenericDoc = { id: IdField; sharedList: AutoPk; user: AutoPk }
    const annotListEntries: _GenericDoc[] = await params.storageManager
        .collection('sharedAnnotationListEntry')
        .findObjects({ sharedList: { $in: sharedListIds } })
    const listEntries: _GenericDoc[] = await params.storageManager
        .collection('sharedListEntry')
        .findObjects({ sharedList: { $in: sharedListIds } })
    const listTrees: _GenericDoc[] = await params.storageManager
        .collection('sharedListTree')
        .findObjects({ sharedList: { $in: sharedListIds } })
    const listKeys: _GenericDoc[] = []
    const listRoles: _GenericDoc[] = []
    const listRolesByUser: _GenericDoc[] = []
    for (const sharedList of sharedListIds) {
        const keys: _GenericDoc[] = await params.storageManager
            .collection('sharedListKey')
            .findObjects({ sharedList })
        const roles: _GenericDoc[] = await params.storageManager
            .collection('sharedListRole')
            .findObjects({ sharedList })
        listKeys.push(...keys)
        listRoles.push(...roles)
    }

    for (const user of listRoles.map((role) => role.user)) {
        const rolesByUser: _GenericDoc[] = await params.storageManager
            .collection('sharedListRoleByUser')
            .findObjects({ user, sharedList: { $in: sharedListIds } })
        listRolesByUser.push(...rolesByUser)
    }

    const batch: OperationBatch = [
        ...annotListEntries.map((entry) => ({
            collection: 'sharedAnnotationListEntry',
            operation: 'deleteObjects' as const,
            where: { id: entry.id },
        })),
        ...listEntries.map((entry) => ({
            collection: 'sharedListEntry',
            operation: 'deleteObjects' as const,
            where: { id: entry.id },
        })),
        ...listTrees.map((entry) => ({
            collection: 'sharedListTree',
            operation: 'deleteObjects' as const,
            where: { id: entry.id },
        })),
        ...listKeys.map((entry) => ({
            collection: 'sharedListKey',
            operation: 'deleteObjects' as const,
            where: { id: entry.id, sharedList: entry.sharedList },
        })),
        ...listRoles.map((entry) => ({
            collection: 'sharedListRole',
            operation: 'deleteObjects' as const,
            where: { user: entry.user, sharedList: entry.sharedList },
        })),
        ...listRolesByUser.map((entry) => ({
            collection: 'sharedListRoleByUser',
            operation: 'deleteObjects' as const,
            where: { user: entry.user, sharedList: entry.sharedList },
        })),
        ...sharedListIds.map((id) => ({
            collection: 'sharedList',
            operation: 'deleteObjects' as const,
            where: { id },
        })),
    ]
    await params.storageManager.operation('executeBatch', batch)
}

export async function processModifiedListDescription(
    params: ContentSharingHandlerDependencies & {
        personalListReference: PersonalListReference
        personalListDescription: Pick<PersonalListDescription, 'description'>
    },
) {
    const sharedListReference =
        await _getSharedListReferenceForPersonalList(params)
    if (!sharedListReference) {
        return
    }
    await params.storageModules.contentSharing.updateListDescription(
        sharedListReference,
        params.personalListDescription.description,
    )
}

export async function processCreatedAnnotationListEntry(
    params: ContentSharingHandlerDependencies & {
        personalListRef: PersonalListReference
        personalAnnotationRef: PersonalAnnotationReference
        normalizedPageUrl: string
    },
) {
    const entryData = await getSharedListDataForAnnotation(params)
    if (!entryData) {
        return
    }
    await _ensureSharedListEntryExists({
        ...params,
        listReference: entryData.sharedListReference,
    })
    await params.storageModules.contentSharing.addAnnotationsToLists({
        creator: params.userReference,
        sharedListReferences: [entryData.sharedListReference],
        sharedAnnotations: [
            {
                reference: entryData.sharedAnnotationReference,
                normalizedPageUrl: params.normalizedPageUrl,
                createdWhen: Date.now(),
            },
        ],
    })
}

export async function processDeletedAnnotationListEntry(
    params: ContentSharingHandlerDependencies & {
        personalListRef: PersonalListReference
        personalAnnotationRef: PersonalAnnotationReference
    },
) {
    const entryData = await getSharedListDataForAnnotation(params)
    if (!entryData) {
        return
    }
    await params.storageModules.contentSharing.removeAnnotationsFromLists({
        sharedListReferences: [entryData.sharedListReference],
        sharedAnnotationReferences: [entryData.sharedAnnotationReference],
    })
}

async function getSharedListDataForAnnotation(
    params: ContentSharingHandlerDependencies & {
        personalListRef: PersonalListReference
        personalAnnotationRef: PersonalAnnotationReference
    },
) {
    const { privacyLevel } = (await params.storageUtils.findOne<{
        privacyLevel: AnnotationPrivacyLevels
    }>('personalAnnotationPrivacyLevel', {
        personalAnnotation: params.personalAnnotationRef.id,
    })) ?? { privacyLevel: AnnotationPrivacyLevels.PRIVATE }

    // TODO: optimization - If becoming public, check if there is a personalListEntry for this list + page. If so, short circuit the entry deletion and return null, else continue on so that it gets deleted
    //  Currently now it will always delete the sharedAnnotationListEntry, and any lists it should be a part of (parent page lists) will
    //  have entries recreated. This works, but adds unnecessary writes
    // if (maybeGetAnnotationPrivacyState(privacyLevel)?.public) {
    //     return null
    // }

    const [listShare, annotationShare] = (await Promise.all([
        params.storageUtils.findOne<PersonalListShare>('personalListShare', {
            personalList: params.personalListRef.id,
        }),
        params.storageUtils.findOne<PersonalAnnotationShare>(
            'personalAnnotationShare',
            {
                personalAnnotation: params.personalAnnotationRef.id,
            },
        ),
    ])) as [PersonalListShare, PersonalAnnotationShare]
    if (!listShare || !annotationShare || !annotationShare.excludeFromLists) {
        return null
    }
    const sharedListReference: SharedListReference = {
        type: 'shared-list-reference',
        id: maybeInt(listShare.remoteId),
    }
    const sharedAnnotationReference: SharedAnnotationReference = {
        type: 'shared-annotation-reference',
        id: maybeInt(annotationShare.remoteId),
    }
    return { sharedListReference, sharedAnnotationReference }
}

export async function processCreatedListEntry(
    params: ContentSharingHandlerDependencies & {
        personalListReference: PersonalListReference
        contentMetadata: PersonalContentMetadata & IdField
        createdWhen: number
        normalizedPageUrl: string
        remoteListEntryId?: string
        /** Should be included for PDF pages */
        contentLocators?: PersonalContentLocator[]
    },
) {
    const sharedListReference =
        await _getSharedListReferenceForPersonalList(params)
    if (!sharedListReference) {
        return
    }

    const pageTitle = params.contentMetadata.title!
    const originalUrl = params.contentMetadata.canonicalUrl
    const sharedListEntryReference: SharedListEntryReference =
        params.remoteListEntryId
            ? {
                  type: 'shared-list-entry-reference',
                  id: maybeInt(params.remoteListEntryId),
              }
            : undefined

    await _ensurePageInfo({
        ...params,
        pageInfo: {
            createdWhen: '$now' as any,
            normalizedUrl: params.normalizedPageUrl,
            originalUrl,
            fullTitle: pageTitle,
        },
    })
    await params.storageModules.contentSharing.createListEntries({
        listReference: sharedListReference,
        listEntries: [
            {
                reference: sharedListEntryReference,
                createdWhen: params.createdWhen,
                entryTitle: pageTitle ?? null,
                normalizedUrl: params.normalizedPageUrl,
                originalUrl,
            },
        ],
        userReference: params.userReference,
    })

    const annotationShares = await _findAnnotationSharesForMetadata(params)
    await params.storageModules.contentSharing.addAnnotationsToLists({
        creator: params.userReference,
        sharedAnnotations: annotationShares
            .filter((share) => !share.excludeFromLists)
            .map((share) => ({
                reference: {
                    type: 'shared-annotation-reference',
                    id: maybeInt(share.remoteId),
                },
                createdWhen: share.createdWhen ?? Date.now(),
                normalizedPageUrl: params.normalizedPageUrl,
            })),
        sharedListReferences: [sharedListReference],
    })

    if (params.contentLocators != null) {
        const fingerprints = params.contentLocators
            .filter((l) => !!l.fingerprint && !!l.fingerprintScheme)
            .map((l) => ({
                fingerprint: l.fingerprint,
                fingerprintScheme: l.fingerprintScheme as FingerprintSchemeType,
            }))
        const locators = params.contentLocators
            .filter(
                (l) =>
                    l.locationScheme !== LocationSchemeType.FilesystemPathV1 &&
                    l.locationType !== ContentLocatorType.MemexCloud,
            )
            .map((l) => ({
                locationScheme: l.locationScheme as LocationSchemeType,
                location:
                    l.locationScheme === LocationSchemeType.UploadStorage
                        ? l.location
                        : undefined,
                originalUrl: l.originalLocation ?? null,
            }))

        await params.storageModules.contentSharing.createLocatorsAndFingerprintsForList(
            {
                listReferences: [sharedListReference],
                normalizedPageUrl: params.normalizedPageUrl,
                creator: params.userReference,
                fingerprints,
                locators,
            },
        )
    }
}

export async function processDeletedListEntry(
    params: ContentSharingHandlerDependencies & {
        personalListReference: PersonalListReference
        contentMetadata: PersonalContentMetadata & IdField
        normalizedPageUrl: string
    },
) {
    const sharedListReference =
        await _getSharedListReferenceForPersonalList(params)
    if (!sharedListReference) {
        return
    }

    await params.storageModules.contentSharing.removeListEntries({
        listReference: sharedListReference,
        normalizedUrl: params.normalizedPageUrl,
    })

    const annotationShares = await _findAnnotationSharesForMetadata(params)
    await params.storageModules.contentSharing.removeAnnotationsFromLists({
        sharedAnnotationReferences: annotationShares.map((share) => ({
            type: 'shared-annotation-reference',
            id: maybeInt(share.remoteId),
        })),
        sharedListReferences: [sharedListReference],
    })
}

export async function processCreatedPDFUploadLocator(
    params: ContentSharingHandlerDependencies & {
        contentLocator: Pick<
            PersonalContentLocator,
            | 'fingerprint'
            | 'fingerprintScheme'
            | 'location'
            | 'locationScheme'
            | 'originalLocation'
        >
        normalizedPageUrl: string
    },
) {
    const fingerprint = pick(
        params.contentLocator,
        'fingerprint',
        'fingerprintScheme',
    )

    await params.storageModules.contentSharing.createUnlistedLocatorsAndFingerprints(
        {
            creator: params.userReference,
            normalizedPageUrl: params.normalizedPageUrl,
            fingerprints:
                fingerprint.fingerprint && fingerprint.fingerprintScheme
                    ? [
                          {
                              fingerprint: fingerprint.fingerprint!,
                              fingerprintScheme:
                                  fingerprint.fingerprintScheme! as FingerprintSchemeType,
                          },
                      ]
                    : [],
            locators:
                params.contentLocator.locationScheme ===
                LocationSchemeType.UploadStorage
                    ? [
                          {
                              location: params.contentLocator.location,
                              originalUrl:
                                  params.contentLocator.originalLocation,
                              locationScheme: LocationSchemeType.UploadStorage,
                          },
                      ]
                    : [],
        },
    )
}

async function _findAnnotationSharesForMetadata(
    params: ContentSharingHandlerDependencies & {
        contentMetadata: PersonalContentMetadata & IdField
    },
) {
    const personalAnnotations = await params.storageUtils.findMany<
        PersonalAnnotation & IdField
    >('personalAnnotation', {
        personalContentMetadata: params.contentMetadata.id,
    })
    return params.storageUtils.findManyUsingIn<PersonalAnnotationShare>(
        'personalAnnotationShare',
        {},
        'personalAnnotation',
        personalAnnotations.map((annotation) => annotation.id),
    )
}

export async function processCreatedAnnotationShare(
    params: ContentSharingHandlerDependencies &
        CreatedAnnotationShareDependencies & { isPdf: boolean },
) {
    await _ensurePageInfo({
        ...params,
        pageInfo: {
            createdWhen: '$now' as any,
            normalizedUrl: params.normalizedPageUrl,
            originalUrl: params.personalContentMetadata.canonicalUrl,
            fullTitle: params.personalContentMetadata.title,
        },
    })
    const annotation = params.personalAnnotation
    const { selector } = params.personalAnnotationSelector ?? {}
    const listReferences = params.annotationShare.excludeFromLists
        ? []
        : await _getSharedListReferencesForContentMetadata(params)

    await params.storageModules.contentSharing.createAnnotations({
        creator: params.userReference,
        listReferences,
        annotationsByPage: {
            [params.normalizedPageUrl]: [
                {
                    id:
                        params.autoPkType === 'string'
                            ? params.annotationShare?.remoteId
                            : maybeInt(params.annotationShare.remoteId),
                    localId: annotation.id as string,
                    createdWhen: annotation.createdWhen,
                    body: annotation.body ?? null,
                    color: annotation.color ?? null,
                    comment: annotation.comment ?? null,
                    selector: selector ? JSON.stringify(selector) : null,
                },
            ],
        },
    })

    if (!params.isPdf) {
        return
    }

    // Create sharedContentLocators if not already existing (for the case of an shared annotation for a PDF not part of any list)
    const { locators: existingSharedLocators } =
        await params.storageModules.contentSharing.findContentLocatorsByUrlAndUser(
            {
                normalizedUrl: params.normalizedPageUrl,
                userReference: params.userReference,
            },
        )
    if (existingSharedLocators.length) {
        return
    }

    // Use personalLocators as the data source
    let personalLocators =
        await params.storageUtils.findMany<PersonalContentLocator>(
            'personalContentLocator',
            {
                personalContentMetadata: params.personalContentMetadata.id,
                locationType: { $ne: ContentLocatorType.MemexCloud },
            },
        )
    personalLocators = personalLocators.filter(
        (l) =>
            l.fingerprint ||
            l.locationScheme === LocationSchemeType.UploadStorage,
    )
    if (!personalLocators.length) {
        return
    }

    await params.storageModules.contentSharing.createUnlistedLocatorsAndFingerprints(
        {
            creator: params.userReference,
            normalizedPageUrl: params.normalizedPageUrl,
            fingerprints: personalLocators
                .filter((l) => l.fingerprint != null)
                .map((l) => ({
                    fingerprint: l.fingerprint,
                    fingerprintScheme: FingerprintSchemeType.PdfV1,
                })),
            locators: personalLocators
                .filter(
                    (l) =>
                        l.locationScheme !==
                        LocationSchemeType.FilesystemPathV1,
                )
                .map((l) => ({
                    locationScheme: l.locationScheme as LocationSchemeType,
                    location:
                        l.locationScheme === LocationSchemeType.UploadStorage
                            ? l.location
                            : undefined,
                    originalUrl: l.originalLocation ?? null,
                })),
        },
    )
}

export async function processModifiedAnnotationShare(
    params: ContentSharingHandlerDependencies & {
        personalContentMetadata: Pick<PersonalContentMetadata, 'title'> &
            IdField
        personalAnnotation: Pick<PersonalAnnotation, 'createdWhen'>
        sharedAnnotationReference: SharedAnnotationReference
        normalizedPageUrl: string
        oldValue: Pick<PersonalAnnotationShare, 'excludeFromLists'>
        newValue: Pick<PersonalAnnotationShare, 'excludeFromLists'>
    },
) {
    const shouldAddToLists =
        params.oldValue.excludeFromLists && !params.newValue.excludeFromLists
    const shouldRemoveFromLists =
        !params.oldValue.excludeFromLists && params.newValue.excludeFromLists

    if (!shouldAddToLists && !shouldRemoveFromLists) {
        return
    }

    const sharedListReferences =
        await _getSharedListReferencesForContentMetadata(params)
    if (shouldAddToLists) {
        await params.storageModules.contentSharing.addAnnotationsToLists({
            creator: params.userReference,
            sharedListReferences,
            sharedAnnotations: [
                {
                    createdWhen: params.personalAnnotation.createdWhen,
                    normalizedPageUrl: params.normalizedPageUrl,
                    reference: params.sharedAnnotationReference,
                },
            ],
        })
    } else if (shouldRemoveFromLists) {
        await params.storageModules.contentSharing.removeAnnotationsFromLists({
            sharedListReferences,
            sharedAnnotationReferences: [params.sharedAnnotationReference],
        })
    }
}

export async function processDeletedAnnotationShare(
    params: ContentSharingHandlerDependencies & {
        annotationShare: Pick<PersonalAnnotationShare, 'remoteId'>
    },
) {
    await params.storageModules.contentSharing.removeAnnotations({
        sharedAnnotationReferences: [
            {
                type: 'shared-annotation-reference',
                id: maybeInt(params.annotationShare.remoteId),
            },
        ],
    })
}

export async function processModifiedAnnotation(
    params: ContentSharingHandlerDependencies & {
        personalAnnotationReference: PersonalAnnotationReference
        oldValue: Pick<PersonalAnnotation, 'comment' | 'body' | 'color'>
        newValue: Pick<PersonalAnnotation, 'comment' | 'body' | 'color'>
    },
) {
    if (
        params.oldValue.comment === params.newValue.comment &&
        params.oldValue.color === params.newValue.color &&
        params.oldValue.body === params.newValue.body
    ) {
        return
    }
    const annotationShare =
        await params.storageUtils.findOne<PersonalAnnotationShare>(
            'personalAnnotationShare',
            {
                personalAnnotation: params.personalAnnotationReference.id,
            },
        )
    if (!annotationShare) {
        return
    }
    const sharedAnnotationReference = {
        type: 'shared-annotation-reference' as const,
        id: maybeInt(annotationShare.remoteId),
    }
    if (params.newValue.comment !== params.oldValue.comment) {
        await params.storageModules.contentSharing.updateAnnotationComment({
            sharedAnnotationReference,
            updatedComment: params.newValue.comment,
        })
    }
    if (params.newValue.body !== params.oldValue.body) {
        await params.storageModules.contentSharing.updateAnnotationHighlight({
            sharedAnnotationReference,
            updatedHighlight: params.newValue.body,
        })
    }
    if (params.newValue.color !== params.oldValue.color) {
        await params.storageModules.contentSharing.updateAnnotationColor({
            sharedAnnotationReference,
            updatedColor: params.newValue.color,
        })
    }
}

export async function processDeletedAnnotation(
    params: ContentSharingHandlerDependencies & {
        personalAnnotationReference: PersonalAnnotationReference
        localId: string
    },
) {
    const annotationShare = await params.storageUtils.findOne<
        PersonalAnnotationShare & IdField
    >('personalAnnotationShare', {
        personalAnnotation: params.personalAnnotationReference.id,
    })
    if (!annotationShare) {
        return
    }
    await params.storageModules.contentSharing.removeAnnotations({
        sharedAnnotationReferences: [
            {
                type: 'shared-annotation-reference',
                id: maybeInt(annotationShare.remoteId),
            },
        ],
    })
    await params.storageUtils.deleteById(
        'personalAnnotationShare',
        annotationShare.id,
        { localId: params.localId },
    )
}

export async function processCreatedAnnotationPrivacyLevel(
    params: ContentSharingHandlerDependencies & {},
) {}

const isPrivacyLevelShared = (
    privacyLevel: PersonalAnnotationPrivacyLevel,
): boolean =>
    [
        AnnotationPrivacyLevels.SHARED,
        AnnotationPrivacyLevels.SHARED_PROTECTED,
    ].includes(privacyLevel.privacyLevel)

export async function processModifiedAnnotationPrivacyLevel(
    params: ContentSharingHandlerDependencies &
        CreatedAnnotationShareDependencies & {
            previousPrivacyLevel: PersonalAnnotationPrivacyLevel
            nextPrivacyLevel: PersonalAnnotationPrivacyLevel
        },
) {
    const madeNonPublic =
        isPrivacyLevelShared(params.previousPrivacyLevel) &&
        !isPrivacyLevelShared(params.nextPrivacyLevel)
    if (madeNonPublic) {
        await ensureAnnotationsOnlyInSelectedLists(params)
        return
    }

    const madePublic =
        !isPrivacyLevelShared(params.previousPrivacyLevel) &&
        isPrivacyLevelShared(params.nextPrivacyLevel)
    if (madePublic) {
        await ensureAnnotationsInAllLists(params)
    }
    // if (
    //     !isPrivacyLevelShared(params.previousPrivacyLevel) &&
    //     isPrivacyLevelShared(params.nextPrivacyLevel)
    // ) {
    //     await processCreatedAnnotationShare(params)
    // }
}

async function ensureAnnotationsOnlyInSelectedLists(
    params: ContentSharingHandlerDependencies &
        Pick<
            CreatedAnnotationShareDependencies,
            'annotationShare' | 'personalAnnotation' | 'normalizedPageUrl'
        >,
) {
    const sharedAnnotationId = maybeInt(params.annotationShare.remoteId)
    const sharedAnnotationReference: SharedAnnotationReference = {
        type: 'shared-annotation-reference',
        id: sharedAnnotationId,
    }
    const existingSharedAnnotationEntries =
        await params.storageModules.contentSharing.getAnnotationListEntriesForAnnotation(
            {
                annotationReference: sharedAnnotationReference,
            },
        )
    const personalAnnotationEntries = await params.storageUtils.findMany<
        PersonalAnnotationListEntry & {
            personalList: AutoPk
        }
    >('personalAnnotationListEntry', {
        personalAnnotation: params.personalAnnotation.id,
    })
    const listShares =
        await params.storageUtils.findManyUsingIn<PersonalListShare>(
            'personalListShare',
            {},
            'personalList',
            personalAnnotationEntries.map((entry) => entry.personalList),
        )
    const selectedSharedListIds = listShares.map(
        (share) => maybeInt(share.remoteId) as AutoPk,
    )

    const listIdsToAdd = selectedSharedListIds.filter(
        (id) =>
            !existingSharedAnnotationEntries.find(
                (entry) => entry.sharedList.id === id,
            ),
    )
    const entriesToRemove = existingSharedAnnotationEntries
        .filter((entry) => !selectedSharedListIds.includes(entry.sharedList.id))
        .map((entry) => entry.reference)

    await Promise.all([
        params.storageModules.contentSharing.addAnnotationsToLists({
            skipCheckExisting: true,
            creator: params.userReference,
            sharedAnnotations: [
                {
                    reference: sharedAnnotationReference,
                    normalizedPageUrl: params.normalizedPageUrl,
                    createdWhen: Date.now(),
                },
            ],
            sharedListReferences: listIdsToAdd.map((id) => ({
                type: 'shared-list-reference',
                id,
            })),
        }),
        params.storageModules.contentSharing.removeAnnotationListEntries({
            annotationEntryReferences: entriesToRemove,
        }),
    ])
}

async function ensureAnnotationsInAllLists(
    params: ContentSharingHandlerDependencies &
        CreatedAnnotationShareDependencies & {
            previousPrivacyLevel: PersonalAnnotationPrivacyLevel
            nextPrivacyLevel: PersonalAnnotationPrivacyLevel
        },
) {
    const sharedAnnotationId = maybeInt(params.annotationShare.remoteId)
    const sharedAnnotationReference: SharedAnnotationReference = {
        type: 'shared-annotation-reference',
        id: sharedAnnotationId,
    }
    const sharedListReferences =
        await _getSharedListReferencesForContentMetadata(params)
    await params.storageModules.contentSharing.addAnnotationsToLists({
        creator: params.userReference,
        sharedListReferences,
        sharedAnnotations: [
            {
                createdWhen: params.personalAnnotation.createdWhen,
                normalizedPageUrl: params.normalizedPageUrl,
                reference: sharedAnnotationReference,
            },
        ],
    })
}

export async function processDeletedAnnotationPrivacyLevel(
    params: ContentSharingHandlerDependencies & {},
) {}

async function _ensureSharedListEntryExists(
    params: ContentSharingHandlerDependencies & {
        normalizedPageUrl: string
        listReference: SharedListReference
    },
): Promise<void> {
    const existing =
        await params.storageModules.contentSharing.getListEntryByListAndUrl({
            listReference: params.listReference,
            normalizedPageUrl: params.normalizedPageUrl,
        })
    if (existing) {
        return
    }

    const pageInfo =
        await params.storageModules.contentSharing.getPageInfoByCreatorAndUrl({
            normalizedUrl: params.normalizedPageUrl,
            creatorReference: params.userReference,
        })
    if (!pageInfo) {
        throw new Error(
            `Could not find sharedPageInfo to create sharedListEntry from for page ${params.normalizedPageUrl} in list ${params.listReference.id}`,
        )
    }

    await params.storageModules.contentSharing.createListEntries({
        listReference: params.listReference,
        userReference: params.userReference,
        listEntries: [
            {
                normalizedUrl: params.normalizedPageUrl,
                originalUrl: pageInfo.pageInfo.originalUrl,
                entryTitle: pageInfo.pageInfo.fullTitle ?? null,
            },
        ],
    })
}

async function _ensurePageInfo(
    params: ContentSharingHandlerDependencies & {
        pageInfo: Omit<SharedPageInfo, 'updatedWhen'>
    },
): Promise<void> {
    const { pageInfo } = params
    const pageReference =
        await params.storageModules.contentSharing.ensurePageInfo({
            pageInfo: {
                ...pageInfo,
                fullTitle: pageInfo.fullTitle ?? null,
            },
            creatorReference: params.userReference,
        })
    params.services.activityStreams
        .followEntity({
            entityType: 'sharedPageInfo',
            entity: pageReference,
            feeds: { home: true },
        })
        .catch((err) => {
            console.error('Error following page: ', err.message)
        })
}

async function _shareListEntries(
    params: ContentSharingHandlerDependencies & {
        personalListReference: PersonalListReference
        sharedListReference: SharedListReference
    },
) {
    const { storageUtils } = params
    const listEntries = await storageUtils.findMany<
        PersonalListEntry & { personalContentMetadata: AutoPk }
    >('personalListEntry', { personalList: params.personalListReference.id })
    const contentMetadata = keyBy(
        await storageUtils.findManyByIds<
            PersonalContentMetadata & { id: AutoPk }
        >(
            'personalContentMetadata',
            listEntries.map((entry) => entry.personalContentMetadata),
        ),
        'id',
    )
    let allLocators = await storageUtils.findManyUsingIn<
        PersonalContentLocator & { personalContentMetadata: AutoPk }
    >(
        'personalContentLocator',
        {},
        'personalContentMetadata',
        Object.values(contentMetadata).map((metadata) => metadata.id),
    )

    const allLocatorsByMetadataId = new Map<AutoPk, PersonalContentLocator[]>()
    const filteredLocatorsByMetadataId = new Map<
        AutoPk,
        PersonalContentLocator[]
    >()

    for (const { id } of Object.values(contentMetadata)) {
        const locators = allLocators
            .filter((locator) => locator.personalContentMetadata === id)
            .sort((locator) =>
                locator.locationType === ContentLocatorType.MemexCloud ? -1 : 1,
            )

        if (!locators.length) {
            continue
        }

        allLocatorsByMetadataId.set(id, locators)
        // We don't currently support local filesystem locators to be shared, so don't factor those in
        filteredLocatorsByMetadataId.set(
            id,
            locators.filter(
                (locator) =>
                    locator.locationScheme !==
                    LocationSchemeType.FilesystemPathV1,
            ),
        )
    }

    const chunkSize = 100
    for (const entryChunk of chunk(listEntries, chunkSize)) {
        const data: AddSharedListEntriesAction['data'] = entryChunk
            .map((entry) => {
                const metadata = contentMetadata[entry.personalContentMetadata]
                const locator =
                    metadata &&
                    filteredLocatorsByMetadataId
                        .get(metadata.id)
                        ?.find(
                            (locator) =>
                                locator.locationScheme ===
                                LocationSchemeType.NormalizedUrlV1,
                        )
                if (!metadata || !locator) {
                    return null
                }
                return {
                    createdWhen: entry.createdWhen ?? ('$now' as '$now'),
                    entryTitle:
                        metadata?.title ?? metadata?.canonicalUrl ?? null,
                    normalizedUrl: locator.location,
                    originalUrl: metadata.canonicalUrl,
                }
            })
            .filter((entry) => !!entry)

        await params.storageModules.contentSharing.createListEntries({
            listReference: params.sharedListReference,
            listEntries: data.map((entry) => ({
                ...entry,
                entryTitle: entry.entryTitle ?? null,
            })),
            userReference: params.userReference,
        })
    }

    const personalAnnotations = keyBy(
        await params.storageUtils.findManyUsingIn<
            PersonalAnnotation &
                IdField & {
                    personalContentMetadata: AutoPk
                }
        >(
            'personalAnnotation',
            {},
            'personalContentMetadata',
            Object.values(contentMetadata).map((metadata) => metadata.id),
        ),
        'id',
    )
    const annotationShares = await params.storageUtils.findManyUsingIn<
        PersonalAnnotationShare & {
            personalAnnotation: AutoPk
        }
    >(
        'personalAnnotationShare',
        {},
        'personalAnnotation',
        Object.values(personalAnnotations).map((annotation) => annotation.id),
    )

    const getLocatorByAnnotationId = (annotationId: AutoPk) =>
        filteredLocatorsByMetadataId
            .get(personalAnnotations[annotationId].personalContentMetadata)
            ?.find(
                (locator) =>
                    locator.locationScheme ===
                    LocationSchemeType.NormalizedUrlV1,
            )

    await params.storageModules.contentSharing.addAnnotationsToLists({
        creator: params.userReference,
        sharedAnnotations: annotationShares
            .filter(
                (share) =>
                    !share.excludeFromLists ||
                    !getLocatorByAnnotationId(share.personalAnnotation),
            )
            .map((share) => ({
                reference: {
                    type: 'shared-annotation-reference',
                    id: maybeInt(share.remoteId),
                },
                createdWhen: share.createdWhen ?? Date.now(),
                normalizedPageUrl: getLocatorByAnnotationId(
                    share.personalAnnotation,
                )?.location,
            })),
        sharedListReferences: [params.sharedListReference],
    })

    for (const [
        baseContentLocator,
        ...contentLocators
    ] of allLocatorsByMetadataId.values()) {
        if (!baseContentLocator) {
            continue
        }

        const fingerprints = contentLocators
            .filter((l) => !!l.fingerprint && !!l.fingerprintScheme)
            .map((l) => ({
                fingerprint: l.fingerprint,
                fingerprintScheme: l.fingerprintScheme as FingerprintSchemeType,
            }))

        const locators = contentLocators
            .filter(
                (l) => l.locationScheme !== LocationSchemeType.FilesystemPathV1,
            )
            .map((l) => ({
                locationScheme: l.locationScheme as LocationSchemeType,
                location:
                    l.locationScheme === LocationSchemeType.UploadStorage
                        ? l.location
                        : undefined,
                originalUrl: l.originalLocation ?? null,
            }))

        await params.storageModules.contentSharing.createLocatorsAndFingerprintsForList(
            {
                listReferences: [params.sharedListReference],
                normalizedPageUrl: baseContentLocator.location,
                creator: params.userReference,
                fingerprints,
                locators,
            },
        )
    }
}

async function _getSharedListReferenceForPersonalList(
    params: ContentSharingHandlerDependencies & {
        personalListReference: PersonalListReference
    },
): Promise<SharedListReference | null> {
    const listShare = await params.storageUtils.findOne<PersonalListShare>(
        'personalListShare',
        {
            personalList: params.personalListReference.id,
        },
    )

    if (!listShare) {
        return null
    }
    return {
        type: 'shared-list-reference',
        id:
            params.autoPkType === 'string'
                ? listShare?.remoteId
                : maybeInt(listShare.remoteId),
    }
}

async function _getSharedListReferencesForPersonalLists(
    params: ContentSharingHandlerDependencies & {
        personalListReferences: PersonalListReference[]
    },
): Promise<SharedListReference[]> {
    const listShares = await params.storageUtils.findMany<PersonalListShare>(
        'personalListShare',
        {
            personalList: {
                $in: params.personalListReferences.map((ref) => ref.id),
            },
        },
    )

    return listShares.map((listShare) => ({
        type: 'shared-list-reference',
        id:
            params.autoPkType === 'string'
                ? listShare?.remoteId
                : maybeInt(listShare.remoteId),
    }))
}

async function _getSharedListReferencesForContentMetadata(
    params: ContentSharingHandlerDependencies & {
        personalContentMetadata: IdField
    },
): Promise<AutoPkStorageReference<'shared-list-reference'>[]> {
    const personalListEntries = await params.storageUtils.findMany<
        PersonalListEntry & { personalList: AutoPk }
    >('personalListEntry', {
        personalContentMetadata: params.personalContentMetadata.id,
    })
    const personalListIds = [
        ...new Set(personalListEntries.map((entry) => entry.personalList)),
    ]
    const personalListShares = await params.storageUtils.findManyUsingIn<
        PersonalListShare & { personalList: AutoPk }
    >('personalListShare', {}, 'personalList', personalListIds)
    const sharedListIds = personalListShares.map((share) =>
        maybeInt(share.remoteId),
    )
    return sharedListIds.map(
        (id): SharedListReference => ({ type: 'shared-list-reference', id }),
    )
}
