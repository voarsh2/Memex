import type {
    ListSharingServiceInterface,
    GenerateServerID,
    AnnotationSharingStates,
    AnnotationSharingServiceInterface,
} from './types'
import type { ContentSharingClientStorage } from '../client-storage'
import type {
    AnnotListEntry,
    Annotation,
    PageListEntry,
    List,
} from './dupe-types'
import { AnnotationPrivacyLevels } from '../../annotations/types'
import type ListKeysService from './list-keys'
import { SharedListRoleID } from '../types'
import { maybeInt } from '../../utils/conversion'
import type { AutoPk } from '../../storage/types'

export interface Dependencies {
    waitForSync: () => Promise<void>
    generateServerId: GenerateServerID
    storage: ContentSharingClientStorage
    listKeysService: Pick<
        ListKeysService,
        'generateKeyLink' | 'getExistingKeyLinksForList'
    >
    annotationSharingService: Pick<
        AnnotationSharingServiceInterface,
        'getAnnotationSharingStates'
    >
    annotationStorage: {
        getAnnotations: (annotationUrls: string[]) => Promise<Annotation[]>
        getEntriesByList: (listId: number) => Promise<AnnotListEntry[]>
        insertAnnotationToList: (e: {
            annotationUrl: string
            listId: number
        }) => Promise<void>
        removeAnnotationFromList: (e: {
            annotationUrl: string
            listId: number
        }) => Promise<void>
    }
    listStorage: {
        getList: (listId: number) => Promise<List | null>
        getListEntriesForPages: (e: {
            listId: number
            normalizedPageUrls: string[]
        }) => Promise<PageListEntry[]>
        insertPageToList: (e: {
            normalizedPageUrl: string
            fullPageUrl: string
            listId: number
        }) => Promise<void>
    }
}

export default class ListSharingService implements ListSharingServiceInterface {
    constructor(private deps: Dependencies) {}

    private async selectivelySharePrivateListAnnotations(
        listId: number,
        annotationLocalToRemoteIdsDict: { [localId: string]: AutoPk },
    ): Promise<AnnotationSharingStates> {
        const annotationUrls = Object.keys(annotationLocalToRemoteIdsDict)
        const sharingStates = await this.deps.annotationSharingService.getAnnotationSharingStates(
            { annotationUrls },
        )

        // Ensure that all parent pages for annotations have a list entry
        const annotationsData = await this.deps.annotationStorage.getAnnotations(
            annotationUrls,
        )
        const annotationParentPageIds = new Set<string>([
            ...annotationsData.map((a) => a.pageUrl),
        ])
        const parentPages = await this.deps.storage.getPages({
            normalizedPageUrls: [...annotationParentPageIds],
        })

        const existingPageListEntries = await this.deps.listStorage.getListEntriesForPages(
            {
                listId,
                normalizedPageUrls: parentPages.map((p) => p.normalizedUrl),
            },
        )
        const pageListEntryUrls = new Set(
            existingPageListEntries.map((e) => e.pageUrl),
        )

        for (const page of parentPages) {
            if (!pageListEntryUrls.has(page.normalizedUrl)) {
                await this.deps.listStorage.insertPageToList({
                    normalizedPageUrl: page.normalizedUrl,
                    fullPageUrl: page.originalUrl,
                    listId,
                })
            }
        }

        const privateAnnotationIds = annotationUrls.filter((url) =>
            [
                AnnotationPrivacyLevels.PRIVATE,
                AnnotationPrivacyLevels.PROTECTED,
            ].includes(sharingStates[url]?.privacyLevel),
        )

        await this.deps.storage.storeAnnotationMetadata(
            privateAnnotationIds.map((localId) => {
                const remoteId =
                    annotationLocalToRemoteIdsDict[localId] ??
                    this.deps.generateServerId('sharedAnnotation').toString()
                sharingStates[localId].hasLink = true
                sharingStates[localId].remoteId = remoteId
                sharingStates[localId].privacyLevel =
                    AnnotationPrivacyLevels.PROTECTED

                return {
                    localId,
                    remoteId,
                    excludeFromLists: true,
                }
            }),
        )

        await this.deps.storage.setAnnotationPrivacyLevelBulk({
            annotations: privateAnnotationIds,
            privacyLevel: AnnotationPrivacyLevels.PROTECTED,
        })

        for (const annotationId of privateAnnotationIds) {
            // NOTE: These 2 calls are not ideal (re-creating the list entry), though doing it to trigger a shared list entry
            //  creation on the server-side. Ideally it would trigger from one of the other data changes here.
            await this.deps.annotationStorage.removeAnnotationFromList({
                listId,
                annotationUrl: annotationId,
            })
            await this.deps.annotationStorage.insertAnnotationToList({
                listId,
                annotationUrl: annotationId,
            })
        }

        return sharingStates
    }

    private async ensureListRemotelyAvailable(
        localListId: number,
        remoteListId?: AutoPk,
        isPrivateList?: boolean,
    ): Promise<{ remoteListId: string; alreadyRemotelyAvailable: boolean }> {
        const existingRemoteId = await this.deps.storage.getRemoteListId({
            localId: localListId,
        })
        if (existingRemoteId) {
            return {
                remoteListId: existingRemoteId,
                alreadyRemotelyAvailable: true,
            }
        }

        const localList = await this.deps.listStorage.getList(localListId)
        if (!localList) {
            throw new Error(
                `Tried to share non-existing list: ID ${localListId}`,
            )
        }

        const newRemoteListId =
            remoteListId?.toString() ??
            this.deps.generateServerId('sharedList').toString()

        await this.deps.storage.storeListId({
            localId: localListId,
            remoteId: newRemoteListId,
            private: isPrivateList ?? false,
        })
        return {
            remoteListId: newRemoteListId,
            alreadyRemotelyAvailable: false,
        }
    }

    private async generateKeyLinks(
        remoteListId: string,
        readWriteKey?: AutoPk,
        waitForSync?: boolean,
    ) {
        if (waitForSync) {
            // NOTE: This sync wait is important if we're creating keys for a new list, so the sync has time to fire off and generate the needed `sharedList`
            //  data on the server before we attempt creating key links (which assume that the `sharedList` exists). Else Firestore will error out due to missing FK
            await this.deps.waitForSync()
        }
        const links = await Promise.all(
            [SharedListRoleID.Commenter, SharedListRoleID.ReadWrite].map(
                (roleID) =>
                    this.deps.listKeysService.generateKeyLink({
                        key: { roleID },
                        listReference: {
                            id: maybeInt(remoteListId),
                            type: 'shared-list-reference',
                        },
                        listKeyReference:
                            roleID === SharedListRoleID.ReadWrite &&
                            readWriteKey
                                ? {
                                      id: readWriteKey,
                                      type: 'shared-list-key-reference',
                                  }
                                : undefined,
                    }),
            ),
        )
        return links
    }

    ensureRemoteAnnotationIdsExistForList: ListSharingServiceInterface['ensureRemoteAnnotationIdsExistForList'] = async (
        listId: number,
    ): Promise<{ [localId: string]: AutoPk }> => {
        const annotationEntries = await this.deps.annotationStorage.getEntriesByList(
            listId,
        )
        const remoteAnnotationIds = await this.deps.storage.getRemoteAnnotationIds(
            {
                localIds: annotationEntries.map((e) => e.url),
            },
        )

        for (const entry of annotationEntries) {
            // If no ID, the annotation hasn't been shared yet - thus optimistically create an ID
            if (remoteAnnotationIds[entry.url] == null) {
                remoteAnnotationIds[entry.url] = this.deps.generateServerId(
                    'sharedAnnotation',
                )
            }
        }
        return remoteAnnotationIds
    }

    shareList: ListSharingServiceInterface['shareList'] = async ({
        isPrivate,
        localListId,
        remoteListId: remoteListIdPreGen,
        collabKey: collabKeyPreGen,
        annotationLocalToRemoteIdsDict,
    }) => {
        const {
            remoteListId,
            alreadyRemotelyAvailable,
        } = await this.ensureListRemotelyAvailable(
            localListId,
            remoteListIdPreGen,
            isPrivate,
        )

        if (alreadyRemotelyAvailable) {
            let {
                links,
            } = await this.deps.listKeysService.getExistingKeyLinksForList({
                listReference: {
                    id: remoteListId,
                    type: 'shared-list-reference',
                },
            })

            // Length 1 means that the contributor link was never created
            if (links.length === 1) {
                links = await this.generateKeyLinks(
                    remoteListId,
                    collabKeyPreGen,
                )
            }

            return {
                linksPromise: new Promise((res) => res(links)),
                remoteListId,
                annotationSharingStatesPromise: this.deps.annotationSharingService.getAnnotationSharingStates(
                    {
                        annotationUrls: Object.keys(
                            annotationLocalToRemoteIdsDict,
                        ),
                    },
                ),
            }
        }

        return {
            remoteListId,
            linksPromise: this.generateKeyLinks(
                remoteListId,
                collabKeyPreGen,
                true,
            ),
            annotationSharingStatesPromise: this.selectivelySharePrivateListAnnotations(
                localListId,
                annotationLocalToRemoteIdsDict,
            ),
        }
    }
}
