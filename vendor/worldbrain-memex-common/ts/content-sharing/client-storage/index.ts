import fromPairs from 'lodash/fromPairs'
import {
    StorageModule,
    StorageModuleConfig,
} from '@worldbrain/storex-pattern-modules/ts'
import { STORAGE_VERSIONS } from '../../browser-extension/storage/versions'
import type {
    SharedListMetadata,
    StoredContentSharingAction,
    AnnotationPrivacyLevel,
} from './types'
import { AnnotationPrivacyLevels } from '../../annotations/types'
import type { SharedAnnotationMetadata } from '../../types/core-data-types/client'

export const COLLECTION_NAMES = {
    annotationPrivacy: 'annotationPrivacyLevels',
    annotationMetadata: 'sharedAnnotationMetadata',
    listMetadata: 'sharedListMetadata',
    shareAction: 'contentSharingAction',
}

export class ContentSharingClientStorage extends StorageModule {
    static generateAnnotationPrivacyLevelId = () => Date.now()

    getConfig = (): StorageModuleConfig => {
        const config: StorageModuleConfig = {
            collections: {
                [COLLECTION_NAMES.listMetadata]: {
                    version: STORAGE_VERSIONS[35].version,
                    fields: {
                        localId: { type: 'int' },
                        remoteId: { type: 'string' },
                        private: { type: 'boolean', optional: true },
                    },
                    indices: [
                        { field: 'localId', pk: true },
                        { field: 'remoteId' },
                    ],
                    history: [
                        {
                            version: STORAGE_VERSIONS[32].version,
                            fields: {
                                localId: { type: 'int' },
                                remoteId: { type: 'string' },
                                private: { type: 'boolean', optional: true },
                            },
                            indices: [{ field: 'localId', pk: true }],
                        },
                        {
                            version: STORAGE_VERSIONS[20].version,
                            fields: {
                                localId: { type: 'int' },
                                remoteId: { type: 'string' },
                            },
                            indices: [{ field: 'localId', pk: true }],
                        },
                    ],
                },
                [COLLECTION_NAMES.annotationMetadata]: {
                    version: STORAGE_VERSIONS[21].version,
                    fields: {
                        localId: { type: 'string' },
                        remoteId: { type: 'string' },
                        excludeFromLists: {
                            type: 'boolean',
                            optional: true,
                        },
                    },
                    indices: [
                        { field: 'localId', pk: true },
                        { field: 'remoteId' },
                    ],
                },
                [COLLECTION_NAMES.annotationPrivacy]: {
                    version: STORAGE_VERSIONS[24].version,
                    fields: {
                        annotation: { type: 'string' }, // TODO: Set this as a proper FK to annotation collection
                        privacyLevel: { type: 'int' },
                        createdWhen: { type: 'datetime' },
                        updatedWhen: { type: 'datetime', optional: true },
                    },
                    indices: [{ field: 'annotation' }],
                },
                [COLLECTION_NAMES.shareAction]: {
                    version: STORAGE_VERSIONS[20].version,
                    fields: {
                        createdWhen: { type: 'timestamp' },
                        action: { type: 'json' },
                    },
                    indices: [{ field: 'createdWhen' }],
                    backup: false,
                    watch: false,
                },
            },
            operations: {
                createListMetadata: {
                    operation: 'createObject',
                    collection: 'sharedListMetadata',
                },
                getListMetadata: {
                    operation: 'findObject',
                    collection: 'sharedListMetadata',
                    args: { localId: '$localId:number' },
                },
                getListMetadataByRemoteId: {
                    operation: 'findObject',
                    collection: 'sharedListMetadata',
                    args: { remoteId: '$remoteId:string' },
                },
                getMetadataForList: {
                    operation: 'findObject',
                    collection: 'sharedListMetadata',
                    args: { localId: '$localId:pk' },
                },
                getMetadataForLists: {
                    operation: 'findObjects',
                    collection: 'sharedListMetadata',
                    args: { localId: { $in: '$localIds:array:pk' } },
                },
                getMetadataForRemoteList: {
                    operation: 'findObject',
                    collection: 'sharedListMetadata',
                    args: { remoteId: '$remoteListId' },
                },
                getAllSharedListMetadata: {
                    operation: 'findObjects',
                    collection: 'sharedListMetadata',
                    args: {},
                },
                deleteMetadataByLocalListId: {
                    operation: 'deleteObject',
                    collection: 'sharedListMetadata',
                    args: { localId: '$localListId:number' },
                },
                updateListPrivacy: {
                    operation: 'updateObjects',
                    collection: 'sharedListMetadata',
                    args: [
                        { localId: '$localId:pk' },
                        { private: '$private:boolean' },
                    ],
                },
                createAnnotationMetadata: {
                    operation: 'createObject',
                    collection: 'sharedAnnotationMetadata',
                },
                getAnnotationMetadata: {
                    operation: 'findObject',
                    collection: 'sharedAnnotationMetadata',
                    args: { localId: '$localId:number' },
                },
                getMetadataForAnnotations: {
                    operation: 'findObjects',
                    collection: 'sharedAnnotationMetadata',
                    args: { localId: { $in: '$localIds:array:pk' } },
                },
                deleteAnnotationMetadata: {
                    operation: 'deleteObjects',
                    collection: 'sharedAnnotationMetadata',
                    args: { localId: { $in: '$localIds:array:pk' } },
                },
                updateAnnotationExcludedFromLists: {
                    operation: 'updateObjects',
                    collection: 'sharedAnnotationMetadata',
                    args: [
                        { localId: '$localId:pk' },
                        { excludeFromLists: '$excludeFromLists:boolean' },
                    ],
                },
                getPages: {
                    // TODO: Doesn't belong here
                    operation: 'findObjects',
                    collection: 'pages',
                    args: { url: { $in: '$normalizedPageUrls:array' } },
                },
                getPage: {
                    // TODO: Doesn't belong here
                    operation: 'findObject',
                    collection: 'pages',
                    args: { url: '$normalizedPageUrl' },
                },

                createAction: {
                    operation: 'createObject',
                    collection: 'contentSharingAction',
                },
                getOldestAction: {
                    operation: 'findObject',
                    collection: 'contentSharingAction',
                    args: [{}, { order: [['createdWhen', 'asc']] }],
                },
                deleteActionById: {
                    operation: 'deleteObject',
                    collection: 'contentSharingAction',
                    args: { id: '$actionId' },
                },
                createAnnotationPrivacyLevel: {
                    collection: COLLECTION_NAMES.annotationPrivacy,
                    operation: 'createObject',
                },
                findAnnotationPrivacyLevel: {
                    collection: COLLECTION_NAMES.annotationPrivacy,
                    operation: 'findObject',
                    args: { annotation: '$annotation:string' },
                },
                findAnnotationPrivacyLevels: {
                    collection: COLLECTION_NAMES.annotationPrivacy,
                    operation: 'findObjects',
                    args: { annotation: { $in: '$annotations:string' } },
                },
                deleteAnnotationPrivacyLevel: {
                    collection: COLLECTION_NAMES.annotationPrivacy,
                    operation: 'deleteObjects',
                    args: { annotation: '$annotation:string' },
                },
                updateAnnotationPrivacyLevel: {
                    collection: COLLECTION_NAMES.annotationPrivacy,
                    operation: 'updateObjects',
                    args: [
                        {
                            annotation: '$annotation:string',
                        },
                        {
                            privacyLevel: '$privacyLevel:int',
                            updatedWhen: '$updatedWhen:timestamp',
                        },
                    ],
                },
            },
        }
        return config
    }

    async storeListId(params: {
        localId: number
        remoteId: string
        private: boolean
    }) {
        const existing = await this.operation('getListMetadata', params)
        if (existing) {
            throw new Error(`List #${params.localId} already has server ID`)
        }
        await this.operation('createListMetadata', {
            localId: params.localId,
            remoteId: params.remoteId,
            private: params.private,
        })
    }

    async updateListPrivacy(params: {
        localId: number
        private: boolean
    }): Promise<void> {
        await this.operation('updateListPrivacy', {
            localId: params.localId,
            private: params.private,
        })
    }

    async getLocalListId(params: { remoteId: string }): Promise<string | null> {
        const existing = await this.operation(
            'getListMetadataByRemoteId',
            params,
        )
        return existing?.localId ?? null
    }

    async getLocalListIds(params: {
        localIds: number[]
    }): Promise<{ [localId: number]: string }> {
        const metadataObjects = await this.operation('getMetadataForLists', {
            localIds: params.localIds,
        })

        return fromPairs(
            metadataObjects.map((object) => [object.localId, object.remoteId]),
        )
    }

    async getRemoteListId(params: { localId: number }): Promise<string | null> {
        const existing = await this.operation('getListMetadata', params)
        return existing?.remoteId ?? null
    }

    async getAllRemoteListIds(): Promise<{ [localId: number]: string }> {
        const metadataObjects: SharedListMetadata[] = await this.operation(
            'getAllSharedListMetadata',
            {},
        )

        return fromPairs(
            metadataObjects.map((object) => [object.localId, object.remoteId]),
        )
    }

    async deleteMetadataByLocalListId(params: {
        localListId: number
    }): Promise<void> {
        await this.operation('deleteMetadataByLocalListId', {
            localListId: params.localListId,
        })
    }

    async getRemoteListIds(params: {
        localIds: number[]
    }): Promise<{ [localId: number]: string }> {
        const metadataObjects: SharedListMetadata[] = await this.operation(
            'getMetadataForLists',
            { localIds: params.localIds },
        )

        return fromPairs(
            metadataObjects.map((object) => [object.localId, object.remoteId]),
        )
    }

    async getRemoteListShareMetadata(params: {
        remoteListId: string
    }): Promise<SharedListMetadata | null> {
        const metadataObject: SharedListMetadata | null = await this.operation(
            'getMetadataForRemoteList',
            { remoteListId: params.remoteListId },
        )
        return metadataObject
    }

    async getListShareMetadata(params: {
        localIds: number[]
    }): Promise<{ [localId: number]: SharedListMetadata }> {
        const metadataObjects: SharedListMetadata[] = await this.operation(
            'getMetadataForLists',
            { localIds: params.localIds },
        )

        return fromPairs(
            metadataObjects.map((object) => [object.localId, object]),
        )
    }

    async storeAnnotationMetadata(
        annotationMetadataList: Array<{
            localId: string
            remoteId: string | number
            excludeFromLists: boolean
        }>,
    ) {
        const remoteAnnotationMetadata = await this.getRemoteAnnotationMetadata(
            {
                localIds: annotationMetadataList.map(
                    (metadata) => metadata.localId,
                ),
            },
        )
        for (const metadata of annotationMetadataList) {
            const existingMetadata = remoteAnnotationMetadata[metadata.localId]
            if (!existingMetadata) {
                await this.operation('createAnnotationMetadata', metadata)
            } else if (
                existingMetadata.excludeFromLists !== metadata.excludeFromLists
            ) {
                await this.setAnnotationsExcludedFromLists({
                    localIds: [metadata.localId],
                    excludeFromLists: metadata.excludeFromLists,
                })
            }
        }
    }

    async setAnnotationsExcludedFromLists(params: {
        localIds: string[]
        excludeFromLists: boolean
    }) {
        let existing = await this.getRemoteAnnotationMetadata({
            localIds: params.localIds,
        })
        for (let localId of params.localIds) {
            let existingMetadata = existing[localId]
            if (!existingMetadata) {
                // TODO: Possibly create if missing
                continue
            } else if (
                existingMetadata.excludeFromLists !== params.excludeFromLists
            ) {
                await this.operation('updateAnnotationExcludedFromLists', {
                    localId,
                    excludeFromLists: params.excludeFromLists,
                })
            }
        }
    }

    async deleteAnnotationMetadata(params: { localIds: string[] }) {
        await this.operation('deleteAnnotationMetadata', params)
    }

    async getRemoteAnnotationIds(params: {
        localIds: string[]
    }): Promise<{ [localId: string]: string | number }> {
        const metadataObjects: Array<{
            localId: string
            remoteId: string | number
        }> = await this.operation('getMetadataForAnnotations', params)
        return fromPairs(
            metadataObjects.map((object) => [object.localId, object.remoteId]),
        )
    }

    async getRemoteAnnotationId(params: {
        localId: string
    }): Promise<string | number | null> {
        const remoteIds = await this.getRemoteAnnotationIds({
            localIds: [params.localId],
        })
        return remoteIds[params.localId] ?? null
    }
    async getRemoteAnnotationMetadata(params: {
        localIds: string[]
    }): Promise<{ [localId: string]: SharedAnnotationMetadata }> {
        const metadataObjects: SharedAnnotationMetadata[] =
            await this.operation('getMetadataForAnnotations', params)
        return fromPairs(
            metadataObjects.map((object) => [object.localId, object]),
        )
    }

    getPage = async (
        normalizedPageUrl: string,
    ): Promise<null | {
        normalizedUrl: string
        originalUrl: string
        fullTitle: string
    }> => {
        const page: {
            url: string
            fullUrl: string
            fullTitle: string
        } = await this.operation('getPage', { normalizedPageUrl })

        return page
            ? {
                  normalizedUrl: page.url,
                  originalUrl: page.fullUrl,
                  fullTitle: page.fullTitle,
              }
            : null
    }

    async getPageTitles(params: { normalizedPageUrls: string[] }) {
        // TODO: Doesn't belong here
        const titles: { [pageUrl: string]: string } = {}
        for (const page of await this.getPages(params)) {
            titles[page.normalizedUrl] = page.fullTitle
        }
        return titles
    }

    getPages = async (params: {
        normalizedPageUrls: string[]
    }): Promise<
        Array<{
            normalizedUrl: string
            originalUrl: string
            fullTitle: string
        }>
    > => {
        const pages: Array<{
            url: string
            fullUrl: string
            fullTitle: string
        }> = await this.operation('getPages', {
            normalizedPageUrls: params.normalizedPageUrls,
        })

        return pages.map((page) => ({
            normalizedUrl: page.url,
            originalUrl: page.fullUrl,
            fullTitle: page.fullTitle,
        }))
    }

    async areListsShared(params: {
        localIds: number[]
    }): Promise<{ [listId: number]: boolean }> {
        const remoteListIds = await this.getRemoteListIds(params)

        return fromPairs(
            params.localIds.map((localId) => [
                localId,
                remoteListIds[localId] != null,
            ]),
        )
    }

    async queueAction(params: {
        action: StoredContentSharingAction
        id?: number
    }): Promise<{ actionId: number }> {
        const { object } = await this.operation('createAction', {
            createdWhen: '$now',
            ...params,
        })
        return { actionId: object.id }
    }

    async peekAction(): Promise<{
        action: StoredContentSharingAction
        id: number
    } | null> {
        const firstAction = await this.operation('getOldestAction', {})
        return firstAction
            ? {
                  id: firstAction.id,
                  action: firstAction.action,
              }
            : null
    }

    async removeAction(params: { actionId: number }) {
        await this.operation('deleteActionById', params)
    }

    async findAnnotationPrivacyLevel(params: {
        annotation: string
    }): Promise<AnnotationPrivacyLevel | null> {
        return this.operation('findAnnotationPrivacyLevel', {
            annotation: params.annotation,
        })
    }

    async getPrivacyLevelsByAnnotation(params: {
        annotations: string[]
    }): Promise<{ [annotationId: string]: AnnotationPrivacyLevel }> {
        const privacyLevels: AnnotationPrivacyLevel[] = await this.operation(
            'findAnnotationPrivacyLevels',
            {
                annotations: params.annotations,
            },
        )

        return privacyLevels.reduce(
            (acc, privacyLevel) => ({
                ...acc,
                [privacyLevel.annotation]: privacyLevel,
            }),
            {},
        )
    }

    async deleteAnnotationPrivacyLevel(params: {
        annotation: string
    }): Promise<void> {
        await this.operation('deleteAnnotationPrivacyLevel', {
            annotation: params.annotation,
        })
    }

    async setAnnotationPrivacyLevelBulk(params: {
        annotations: string[]
        privacyLevel: AnnotationPrivacyLevels
        updatedWhen?: Date
    }): Promise<void> {
        const privacyLevels = await this.getPrivacyLevelsByAnnotation(params)

        for (const annotation of params.annotations) {
            if (privacyLevels[annotation] == null) {
                await this.operation('createAnnotationPrivacyLevel', {
                    id: ContentSharingClientStorage.generateAnnotationPrivacyLevelId(),
                    annotation,
                    privacyLevel: params.privacyLevel,
                    createdWhen: params.updatedWhen ?? new Date(),
                })
                continue
            }

            if (
                privacyLevels[annotation].privacyLevel === params.privacyLevel
            ) {
                continue
            }

            await this.operation('updateAnnotationPrivacyLevel', {
                annotation,
                privacyLevel: params.privacyLevel,
                updatedWhen: params.updatedWhen ?? new Date(),
            })
        }
    }

    async setAnnotationPrivacyLevel(params: {
        annotation: string
        privacyLevel: AnnotationPrivacyLevels
        updatedWhen?: Date
    }): Promise<void> {
        const existing = await this.findAnnotationPrivacyLevel(params)

        if (existing == null) {
            await this.operation('createAnnotationPrivacyLevel', {
                id: ContentSharingClientStorage.generateAnnotationPrivacyLevelId(),
                annotation: params.annotation,
                privacyLevel: params.privacyLevel,
                createdWhen: params.updatedWhen ?? new Date(),
            })
            return
        }

        if (existing.privacyLevel === params.privacyLevel) {
            return
        }

        await this.operation('updateAnnotationPrivacyLevel', {
            annotation: params.annotation,
            privacyLevel: params.privacyLevel,
            updatedWhen: params.updatedWhen ?? new Date(),
        })
    }
}
