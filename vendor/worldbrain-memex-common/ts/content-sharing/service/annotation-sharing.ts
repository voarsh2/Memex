import type {
    AnnotationSharingServiceInterface as ServiceInterface,
    GenerateServerID,
    AnnotationSharingStates,
} from './types'
import type { ContentSharingClientStorage } from '../client-storage'
import { AnnotationPrivacyLevels } from '../../annotations/types'
import { getAnnotationPrivacyState, makeAnnotationPrivacyLevel } from '../utils'
import type { AnnotListEntry, Annotation, PageListEntry } from './dupe-types'

export interface Dependencies {
    addToListSuggestions: (listId: number) => Promise<void>
    generateServerId: GenerateServerID
    storage: ContentSharingClientStorage
    annotationStorage: {
        getAnnotation: (annotationUrl: string) => Promise<Annotation | null>
        getAnnotations: (annotationUrls: string[]) => Promise<Annotation[]>
        getEntriesForAnnotation: (
            annotationUrl: string,
        ) => Promise<AnnotListEntry[]>
        getEntriesForAnnotations: (
            annotationUrls: string[],
        ) => Promise<{ [annotationUrl: string]: AnnotListEntry[] }>
        ensureAnnotationInList: (
            e: {
                annotationUrl: string
                listId: number
            },
            opts?: { skipListExistenceCheck?: boolean },
        ) => Promise<void>
        insertAnnotationToList: (
            e: {
                annotationUrl: string
                listId: number
            },
            opts?: { skipListExistenceCheck?: boolean },
        ) => Promise<void>
        removeAnnotationFromList: (e: {
            annotationUrl: string
            listId: number
        }) => Promise<void>
    }
    listStorage: {
        getEntriesForPage: (normalizedUrl: string) => Promise<PageListEntry[]>
        insertPageToList: (e: {
            normalizedPageUrl: string
            fullPageUrl: string
            listId: number
        }) => Promise<void>
    }
}

export default class AnnotationSharingService implements ServiceInterface {
    constructor(private deps: Dependencies) {}

    private generateRemoteAnnotationId = (): string =>
        this.deps.generateServerId('sharedAnnotation').toString()

    private async fetchSharedListIdsForPage(
        pageUrl: string,
    ): Promise<number[]> {
        const pageListEntries = await this.deps.listStorage.getEntriesForPage(
            pageUrl,
        )
        const pageListIds = pageListEntries.map((e) => e.listId)
        const localListIds = await this.deps.storage.getLocalListIds({
            localIds: pageListIds,
        })
        return pageListIds.filter((listId) => localListIds[listId] != null)
    }

    getAnnotationSharingState: ServiceInterface['getAnnotationSharingState'] = async ({
        annotationUrl,
    }) => {
        const privacyLevel = await this.deps.storage.findAnnotationPrivacyLevel(
            {
                annotation: annotationUrl,
            },
        )
        const privacyState = getAnnotationPrivacyState(
            privacyLevel?.privacyLevel ?? AnnotationPrivacyLevels.PRIVATE,
        )

        const annotation = privacyState.public
            ? await this.deps.annotationStorage.getAnnotation(annotationUrl)
            : null
        const annotationEntries = await this.deps.annotationStorage.getEntriesForAnnotation(
            annotationUrl,
        )
        const remoteId = await this.deps.storage.getRemoteAnnotationId({
            localId: annotationUrl,
        })

        const remoteListIds = await this.deps.storage.getRemoteListIds({
            localIds: annotationEntries.map((e) => e.listId),
        })

        const sharedListIds = new Set<number>()
        const privateListIds = new Set<number>()
        annotationEntries.forEach((entry) => {
            if (remoteListIds[entry.listId] != null) {
                sharedListIds.add(entry.listId)
            } else {
                privateListIds.add(entry.listId)
            }
        })

        if (privacyState.public) {
            const pageListIds = await this.fetchSharedListIdsForPage(
                annotation.pageUrl,
            )
            pageListIds.forEach((listId) => sharedListIds.add(listId))
        }

        return {
            hasLink: !!remoteId,
            remoteId: remoteId ?? undefined,
            sharedListIds: [...sharedListIds],
            privateListIds: [...privateListIds],
            privacyLevel:
                privacyLevel?.privacyLevel ?? AnnotationPrivacyLevels.PRIVATE,
        }
    }

    getAnnotationSharingStates: ServiceInterface['getAnnotationSharingStates'] = async ({
        annotationUrls,
    }) => {
        const states: AnnotationSharingStates = {}

        const privacyLevels = await this.deps.storage.getPrivacyLevelsByAnnotation(
            {
                annotations: annotationUrls,
            },
        )
        const remoteAnnotIds = await this.deps.storage.getRemoteAnnotationIds({
            localIds: annotationUrls,
        })

        const privateAnnotationUrls = new Set<string>()
        const publicAnnotationUrls = new Set<string>()
        for (const annotationUrl of annotationUrls) {
            const privacyState = getAnnotationPrivacyState(
                privacyLevels[annotationUrl]?.privacyLevel ??
                    AnnotationPrivacyLevels.PRIVATE,
            )

            if (privacyState.public) {
                publicAnnotationUrls.add(annotationUrl)
            } else {
                privateAnnotationUrls.add(annotationUrl)
            }
        }

        const publicAnnotations = await this.deps.annotationStorage.getAnnotations(
            [...publicAnnotationUrls],
        )
        const annotationEntries = await this.deps.annotationStorage.getEntriesForAnnotations(
            annotationUrls,
        )

        const listIds = new Set<number>()
        for (const entries of Object.values(annotationEntries)) {
            entries.forEach((e) => listIds.add(e.listId))
        }

        const remoteListIds = await this.deps.storage.getRemoteListIds({
            localIds: [...listIds],
        })

        const getListIds = (
            annotationUrl: string,
            type: 'shared' | 'private',
        ): number[] =>
            (
                annotationEntries[annotationUrl]?.map((e) => e.listId) ?? []
            ).filter((listId) =>
                type === 'shared'
                    ? remoteListIds[listId] != null
                    : remoteListIds[listId] == null,
            )

        for (const annotationUrl of privateAnnotationUrls) {
            states[annotationUrl] = {
                remoteId: remoteAnnotIds[annotationUrl],
                hasLink: !!remoteAnnotIds[annotationUrl],
                sharedListIds: getListIds(annotationUrl, 'shared'),
                privateListIds: getListIds(annotationUrl, 'private'),
                privacyLevel:
                    privacyLevels[annotationUrl]?.privacyLevel ??
                    AnnotationPrivacyLevels.PRIVATE,
            }
        }

        const localListIdsByPageUrl = new Map<string, number[]>()
        for (const annotation of publicAnnotations) {
            let localListIds = localListIdsByPageUrl.get(annotation.pageUrl)

            // If not null, we've already processed another annotation with the same pageUrl
            if (localListIds == null) {
                localListIds = await this.fetchSharedListIdsForPage(
                    annotation.pageUrl,
                )
                localListIdsByPageUrl.set(annotation.pageUrl, localListIds)
            }

            states[annotation.url] = {
                remoteId: remoteAnnotIds[annotation.url],
                hasLink: !!remoteAnnotIds[annotation.url],
                sharedListIds: [...localListIds],
                privateListIds: getListIds(annotation.url, 'private'),
                privacyLevel:
                    privacyLevels[annotation.url]?.privacyLevel ??
                    AnnotationPrivacyLevels.PRIVATE,
            }
        }

        return states
    }

    shareAnnotation: ServiceInterface['shareAnnotation'] = async ({
        sharingState: _sharingState,
        shareToParentPageLists,
        annotationUrl,
        remoteAnnotationId,
        setBulkShareProtected,
        skipPrivacyLevelUpdate,
        excludeFromLists,
    }) => {
        const sharingState =
            _sharingState ??
            (await this.getAnnotationSharingState({ annotationUrl }))

        sharingState.hasLink = true
        if (!sharingState?.remoteId) {
            sharingState.remoteId =
                remoteAnnotationId ?? this.generateRemoteAnnotationId()
            await this.deps.storage.storeAnnotationMetadata([
                {
                    localId: annotationUrl,
                    excludeFromLists:
                        excludeFromLists ?? !shareToParentPageLists ?? true,
                    remoteId: sharingState.remoteId,
                },
            ])
        }

        if (shareToParentPageLists) {
            const annotation = await this.deps.annotationStorage.getAnnotation(
                annotationUrl,
            )

            sharingState.sharedListIds = await this.fetchSharedListIdsForPage(
                annotation.pageUrl,
            )
        } else {
            const annotationEntries = await this.deps.annotationStorage.getEntriesForAnnotation(
                annotationUrl,
            )
            const remoteListIds = await this.deps.storage.getRemoteListIds({
                localIds: annotationEntries.map((e) => e.listId),
            })
            sharingState.sharedListIds = []
            sharingState.privateListIds = []
            annotationEntries.forEach((e) => {
                if (remoteListIds[e.listId] != null) {
                    sharingState.sharedListIds.push(e.listId)
                } else {
                    sharingState.privateListIds.push(e.listId)
                }
            })
        }

        if (!skipPrivacyLevelUpdate) {
            const privacyLevel = makeAnnotationPrivacyLevel({
                public: shareToParentPageLists,
                protected: setBulkShareProtected,
            })
            await this.deps.storage.setAnnotationPrivacyLevel({
                annotation: annotationUrl,
                privacyLevel,
            })
            sharingState.privacyLevel = privacyLevel
        }

        // this.options.analytics.trackEvent({
        //     category: 'ContentSharing',
        //     action: 'shareAnnotation',
        // })

        return sharingState
    }

    addAnnotationToLists: ServiceInterface['addAnnotationToLists'] = async ({
        listIds,
        annotationUrl,
        protectAnnotation,
        skipListExistenceCheck,
    }) => {
        for (const listId of listIds) {
            await this.deps.addToListSuggestions(listId)
        }

        const annotation = await this.deps.annotationStorage.getAnnotation(
            annotationUrl,
        )
        const sharingState = await this.getAnnotationSharingState({
            annotationUrl,
        })
        const privacyState = getAnnotationPrivacyState(
            sharingState.privacyLevel,
        )

        const pageListEntries = await this.deps.listStorage.getEntriesForPage(
            annotation.pageUrl,
        )
        const pageListEntryIds = pageListEntries.map((e) => e.listId)
        const remoteListIds = await this.deps.storage.getRemoteListIds({
            localIds: [...new Set([...pageListEntryIds, ...listIds])],
        })

        // We can skip a few writes if all of the lists to add to are private
        const processPrivateListsOnly = listIds.reduce(
            (prev, curr) => remoteListIds[curr] == null && prev,
            true,
        )

        // In these cases we are making the annotation "selectively shared"
        if (
            !processPrivateListsOnly &&
            (!privacyState.public || protectAnnotation)
        ) {
            sharingState.privacyLevel = AnnotationPrivacyLevels.PROTECTED
            await this.deps.storage.setAnnotationPrivacyLevel({
                annotation: annotationUrl,
                privacyLevel: sharingState.privacyLevel,
            })
        }

        // If making a public annotation "selectively shared", we need to ensure parent page lists are inherited
        if (privacyState.public && protectAnnotation) {
            await this.deps.storage.setAnnotationsExcludedFromLists({
                localIds: [annotationUrl],
                excludeFromLists: true,
            })

            for (const listId of pageListEntryIds) {
                if (remoteListIds[listId] == null) {
                    continue
                }
                await this.deps.annotationStorage.ensureAnnotationInList(
                    {
                        annotationUrl,
                        listId,
                    },
                    { skipListExistenceCheck },
                )
            }
        }

        if (!processPrivateListsOnly && !sharingState?.remoteId) {
            const { remoteId } = await this.shareAnnotation({
                shareToParentPageLists: privacyState.public,
                excludeFromLists: !privacyState.public,
                skipPrivacyLevelUpdate: true,
                annotationUrl,
                sharingState,
            })
            sharingState.remoteId = remoteId
            sharingState.hasLink = true
        }

        const page = await this.deps.storage.getPage(annotation.pageUrl)

        for (const listId of listIds) {
            if (
                [
                    ...sharingState.privateListIds,
                    ...sharingState.sharedListIds,
                ].includes(listId)
            ) {
                continue
            }

            // If list is private, add current annotation to it and move straight on
            if (remoteListIds[listId] == null) {
                await this.deps.annotationStorage.ensureAnnotationInList(
                    {
                        annotationUrl,
                        listId,
                    },
                    { skipListExistenceCheck },
                )
                sharingState.privateListIds.push(listId)
                continue
            }

            // We're no longer requiring parent pages to be members of all lists their annotations are
            // if (!pageListEntryIds.includes(listId) && page != null) {
            //     await this.deps.listStorage.insertPageToList({
            //         listId,
            //         fullPageUrl: page.originalUrl,
            //         normalizedPageUrl: annotation.pageUrl,
            //     })
            // }

            if (!privacyState.public || protectAnnotation) {
                await this.deps.annotationStorage.insertAnnotationToList(
                    {
                        annotationUrl,
                        listId,
                    },
                    { skipListExistenceCheck },
                )
            }

            sharingState.sharedListIds.push(listId)
        }
        return sharingState
    }

    removeAnnotationFromList: ServiceInterface['removeAnnotationFromList'] = async ({
        listId,
        annotationUrl,
    }) => {
        const sharingState = await this.getAnnotationSharingState({
            annotationUrl,
        })

        const excludeList = (id: number) => id !== listId
        sharingState.privateListIds = sharingState.privateListIds.filter(
            excludeList,
        )
        sharingState.sharedListIds = sharingState.sharedListIds.filter(
            excludeList,
        )

        const privacyState = getAnnotationPrivacyState(
            sharingState.privacyLevel,
        )

        const remoteListId = await this.deps.storage.getRemoteListId({
            localId: listId,
        })

        if (!privacyState.public || remoteListId == null) {
            await this.deps.annotationStorage.removeAnnotationFromList({
                annotationUrl,
                listId,
            })

            return sharingState
        }

        const annotation = await this.deps.annotationStorage.getAnnotation(
            annotationUrl,
        )

        // If we get here, we're making a public annotation "selectively shared"
        sharingState.privacyLevel = AnnotationPrivacyLevels.PROTECTED
        await this.deps.storage.setAnnotationPrivacyLevel({
            annotation: annotationUrl,
            privacyLevel: AnnotationPrivacyLevels.PROTECTED,
        })
        await this.deps.storage.setAnnotationsExcludedFromLists({
            localIds: [annotationUrl],
            excludeFromLists: true,
        })

        const pageListEntries = await this.deps.listStorage.getEntriesForPage(
            annotation.pageUrl,
        )
        const pageListEntryIds = new Set(pageListEntries.map((e) => e.listId))
        const remoteListIds = await this.deps.storage.getRemoteListIds({
            localIds: [...pageListEntryIds],
        })

        for (const pageListId of pageListEntryIds) {
            if (pageListId === listId || remoteListIds[pageListId] == null) {
                continue
            }

            await this.deps.annotationStorage.ensureAnnotationInList({
                annotationUrl,
                listId: pageListId,
            })
        }

        return sharingState
    }

    removeAnnotationFromAllLists: ServiceInterface['removeAnnotationFromAllLists'] = async ({
        sharingState: _sharingState,
        annotationUrl,
        setBulkShareProtected,
    }) => {
        const privacyLevel = setBulkShareProtected
            ? AnnotationPrivacyLevels.PROTECTED
            : AnnotationPrivacyLevels.PRIVATE

        const sharingState =
            _sharingState ??
            (await this.getAnnotationSharingState({
                annotationUrl,
            }))

        // Remove annotation only from shared lists
        for (const listId of sharingState.sharedListIds) {
            await this.deps.annotationStorage.removeAnnotationFromList({
                listId,
                annotationUrl,
            })
        }
        sharingState.sharedListIds = []
        sharingState.privacyLevel = privacyLevel

        const allMetadata = await this.deps.storage.getRemoteAnnotationMetadata(
            {
                localIds: [annotationUrl],
            },
        )

        if (
            allMetadata[annotationUrl] != null &&
            !allMetadata[annotationUrl].excludeFromLists
        ) {
            await this.deps.storage.setAnnotationsExcludedFromLists({
                localIds: [annotationUrl],
                excludeFromLists: true,
            })
        }

        await this.deps.storage.setAnnotationPrivacyLevel({
            annotation: annotationUrl,
            privacyLevel,
        })

        // As the annotation will be going from public (implicit list entries, following parent page) to private (explicit list entries),
        //  we need to ensure the remaining, non-shared lists entries exist in the DB
        for (const listId of sharingState.privateListIds) {
            await this.deps.annotationStorage.ensureAnnotationInList({
                listId,
                annotationUrl,
            })
        }

        return sharingState
    }

    setAnnotationLists: ServiceInterface['setAnnotationLists'] = async ({
        annotationUrl,
        listIds,
    }) => {
        const desiredListIds = new Set(listIds)
        const isListShared = await this.deps.storage.areListsShared({
            localIds: [...desiredListIds],
        })
        const sharingState = await this.getAnnotationSharingState({
            annotationUrl,
        })

        // Wipe these, as we'll reset them soon
        sharingState.sharedListIds = []
        sharingState.privateListIds = []

        const existingEntries = await this.deps.annotationStorage.getEntriesForAnnotation(
            annotationUrl,
        )
        const existingListIds = new Set(existingEntries.map((e) => e.listId))
        const listIdsToAdd = new Set<number>()
        const listIdsToRemove = new Set<number>()

        for (const listId of desiredListIds) {
            if (!existingListIds.has(listId)) {
                listIdsToAdd.add(listId)
            }

            if (isListShared[listId]) {
                sharingState.sharedListIds.push(listId)
            } else {
                sharingState.privateListIds.push(listId)
            }
        }

        for (const listId of existingListIds) {
            if (!desiredListIds.has(listId)) {
                listIdsToRemove.add(listId)
            }
        }

        await this.addAnnotationToLists({
            annotationUrl,
            listIds: [...listIdsToAdd],
        })
        // TODO: Optimize this with a bulk "remove annot from lists" endpoint
        for (const listId of listIdsToRemove) {
            await this.removeAnnotationFromList({ annotationUrl, listId })
        }

        return sharingState
    }

    setAnnotationPrivacyLevel: ServiceInterface['setAnnotationPrivacyLevel'] = async ({
        privacyLevel,
        annotationUrl,
        keepListsIfUnsharing,
    }) => {
        const sharingState = await this.getAnnotationSharingState({
            annotationUrl,
        })

        if (
            privacyLevel === AnnotationPrivacyLevels.SHARED ||
            privacyLevel === AnnotationPrivacyLevels.SHARED_PROTECTED
        ) {
            // Annot becoming public
            // Remove all shared list entries, as public annots inherit them from parent page
            for (const listId of sharingState.sharedListIds) {
                await this.deps.annotationStorage.removeAnnotationFromList({
                    listId,
                    annotationUrl,
                })
            }
            await this.deps.storage.setAnnotationsExcludedFromLists({
                localIds: [annotationUrl],
                excludeFromLists: false,
            })

            return this.shareAnnotation({
                annotationUrl,
                setBulkShareProtected:
                    privacyLevel === AnnotationPrivacyLevels.SHARED_PROTECTED,
                shareToParentPageLists: true,
                excludeFromLists: false,
                sharingState,
                remoteAnnotationId: sharingState.remoteId,
            })
        } else if (keepListsIfUnsharing) {
            // Annot becoming "selectively shared"
            // Explicitly set all shared list entries, as they will no longer be inherited from parent page
            for (const listId of sharingState.sharedListIds) {
                await this.deps.annotationStorage.ensureAnnotationInList({
                    listId,
                    annotationUrl,
                })
            }
            await this.deps.storage.setAnnotationsExcludedFromLists({
                localIds: [annotationUrl],
                excludeFromLists: true,
            })

            sharingState.privacyLevel = AnnotationPrivacyLevels.PROTECTED
            await this.deps.storage.setAnnotationPrivacyLevel({
                annotation: annotationUrl,
                privacyLevel: AnnotationPrivacyLevels.PROTECTED,
            })

            return sharingState
        } else {
            // Annot becoming private, not keeping lists
            return this.removeAnnotationFromAllLists({
                sharingState,
                annotationUrl,
                setBulkShareProtected:
                    privacyLevel === AnnotationPrivacyLevels.PROTECTED,
            })
        }
    }
}
