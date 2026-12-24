import chunk from 'lodash/chunk'
import type StorageManager from '@worldbrain/storex/ts'
import type {
    FindManyOptions,
    OperationBatch,
    BatchOperation,
} from '@worldbrain/storex/ts'
import type { IdField, AutoPk } from '../../../storage/types'
import {
    LocationSchemeType,
    DataChangeType,
    DataUsageAction,
    ContentLocatorType,
} from '../../storage/types'
import type {
    PersonalContentMetadata,
    PersonalContentLocator,
} from '../../../web-interface/types/storex-generated/personal-cloud'
import type { TranslationLayerDependencies } from '../types'
import { extractIdFromAnnotationUrl } from './utils'
import { isMemexPageAPdf } from '../../../page-indexing/utils'

export type DeleteReference = {
    id: AutoPk
    collection: string
    changeInfo?: any
    decreaseBlockCount?: boolean
}

export interface DownloadStorageDependencies extends Omit<
    TranslationLayerDependencies,
    'getNow' | 'getConfig' | 'fetch' | 'captureException'
> {}

export interface UploadStorageDependencies extends Omit<
    TranslationLayerDependencies,
    'getConfig' | 'fetch' | 'captureException'
> {}

export class DownloadStorageUtils {
    constructor(
        public deps: DownloadStorageDependencies & {
            personalStorageManager: StorageManager
        },
    ) {}

    async findOne<T = any>(collection: string, where: any): Promise<T> {
        return this.deps.personalStorageManager
            .collection(collection)
            .findObject({ ...where, user: this.deps.userId })
    }

    async count(collection: string, where: any): Promise<number> {
        return this.deps.personalStorageManager
            .collection(collection)
            .countObjects({
                ...where,
                user: this.deps.userId,
            })
    }

    async findMany<T = any>(
        collection: string,
        where: any,
        options?: FindManyOptions,
    ): Promise<T[]> {
        return this.deps.personalStorageManager
            .collection(collection)
            .findObjects(
                {
                    ...where,
                    user: this.deps.userId,
                },
                options,
            )
    }

    async findManyUsingIn<T>(
        collection: string,
        where: any,
        field: string,
        values: AutoPk[],
    ): Promise<T[]> {
        const objects: T[] = []
        await Promise.all(
            chunk(values, 10).map(async (valueChunk) => {
                objects.push(
                    ...(await this.findMany<T>(collection, {
                        [field]: { $in: valueChunk },
                    })),
                )
            }),
        )
        return objects
    }

    async findManyByIds<T>(collection: string, ids: AutoPk[]): Promise<T[]> {
        return this.findManyUsingIn<T>(collection, {}, 'id', ids)
    }

    async findBaseLocatorByMetadata(metadataId: AutoPk): Promise<{
        metadata: PersonalContentMetadata
        locator: PersonalContentLocator
    }> {
        const metadata = await this.findOne<PersonalContentMetadata>(
            'personalContentMetadata',
            { id: metadataId },
        )
        if (!metadata) {
            return { locator: null, metadata: null }
        }
        const isPdf = isMemexPageAPdf({ url: metadata.canonicalUrl })
        const { locator } = await this.findLocatorByMetadata({
            metadataId,
            locationScheme: LocationSchemeType.NormalizedUrlV1,
            locationType: isPdf ? ContentLocatorType.MemexCloud : undefined,
        })
        return { locator, metadata }
    }

    async findLocatorByMetadata(
        args: {
            metadataId: AutoPk
        } & (
            | {
                  locationScheme: LocationSchemeType
                  locationType?: ContentLocatorType | ContentLocatorType[]
              }
            | {
                  locationScheme?: LocationSchemeType
                  locationType: ContentLocatorType | ContentLocatorType[]
              }
        ),
    ): Promise<{ locator?: PersonalContentLocator }> {
        const query: any = { personalContentMetadata: args.metadataId }

        if (args.locationScheme != null) {
            query.locationScheme = args.locationScheme
        }
        if (args.locationType != null) {
            query.locationType =
                args.locationType instanceof Array
                    ? { $in: args.locationType }
                    : args.locationType
        }

        const locator = await this.findOne<PersonalContentLocator>(
            'personalContentLocator',
            query,
        )
        return { locator }
    }

    async findContentLocatorByNormalizedUrl(
        normalizedUrl: string,
        locationScheme = LocationSchemeType.NormalizedUrlV1,
    ) {
        const contentLocator = await this.findOne<
            PersonalContentLocator &
                IdField & { personalContentMetadata: AutoPk }
        >('personalContentLocator', {
            locationScheme,
            location: normalizedUrl,
        })
        return contentLocator
    }

    async findContentMetadataByNormalizedUrl(
        normalizedUrl: string,
        locationScheme = LocationSchemeType.NormalizedUrlV1,
    ) {
        const contentLocator = await this.findContentLocatorByNormalizedUrl(
            normalizedUrl,
            locationScheme,
        )
        if (!contentLocator) {
            return { contentMetadata: null, contentLocator: null }
        }
        const contentMetadata = await this.findOne<
            PersonalContentMetadata & { id: string }
        >('personalContentMetadata', {
            id: contentLocator.personalContentMetadata,
        })
        return { contentMetadata, contentLocator }
    }
}

export class UploadStorageUtils extends DownloadStorageUtils {
    public userDataWriteCount = 0

    constructor(
        public deps: UploadStorageDependencies & {
            personalStorageManager: StorageManager
        },
    ) {
        super(deps)
    }

    async create<T = any>(
        collection: string,
        toCreate: any,
        options?: {
            changeInfo?: any
            skipDataChange?: boolean
            increaseBlockCount?: boolean
        },
    ): Promise<T> {
        this.userDataWriteCount += 1
        const now = this.deps.getNow()

        // NOTE: In any operation, userId should overwrite whatever is in the client-side provided object
        // to prevent users from overwriting each others' data
        const createDoc = {
            createdWhen: now,
            updatedWhen: now,
            ...toCreate,
            user: this.deps.userId,
            createdByDevice: this.deps.deviceId ?? null,
        }

        if (options?.skipDataChange) {
            const { object } = await this.deps.personalStorageManager
                .collection(collection)
                .createObject(createDoc)
            return object
        }

        const personalBatch: OperationBatch = [
            {
                placeholder: 'creation',
                operation: 'createObject',
                collection,
                args: createDoc,
            },
            {
                placeholder: 'change-entry',
                operation: 'createObject',
                collection: 'personalDataChange',
                args: maybeWith(
                    {
                        createdWhen: now,
                        user: this.deps.userId,
                        createdByDevice: this.deps.deviceId,
                        type: DataChangeType.Create,
                        collection,
                    },
                    {
                        info: options?.changeInfo,
                    },
                ),
                replace: [
                    {
                        path: 'objectId',
                        placeholder: 'creation',
                    },
                ],
            },
        ]
        const analyticsBatch: OperationBatch = []
        if (options?.increaseBlockCount) {
            const blockStats: {
                id: AutoPk
                usedBlocks: number
            } = await this.deps.personalStorageManager
                .collection('personalBlockStats')
                .findObject({
                    user: this.deps.userId,
                })

            let operation: (userId: AutoPk) => BatchOperation
            if (blockStats) {
                operation = (userId) => ({
                    placeholder: 'block-count',
                    operation: 'updateObjects',
                    collection: 'personalBlockStats',
                    where: { user: userId, id: blockStats.id },
                    updates: {
                        usedBlocks: blockStats.usedBlocks + 1,
                        lastChange: 1,
                    },
                })
            } else {
                operation = (userId) => ({
                    placeholder: 'block-count',
                    operation: 'createObject',
                    collection: 'personalBlockStats',
                    args: {
                        createdWhen: now,
                        user: userId,
                        usedBlocks: 1,
                        lastChange: 1,
                    },
                })
            }
            personalBatch.push(operation(this.deps.userId))
            if (this.deps.firebaseUserId) {
                analyticsBatch.push(operation(this.deps.firebaseUserId))
            }
        }
        const personalResult = await this.deps.personalStorageManager.operation(
            'executeBatch',
            personalBatch,
        )
        const object = personalResult.info.creation.object as T

        analyticsBatch.push({
            placeholder: 'usage-entry',
            operation: 'createObject',
            collection: 'personalUsageEntry',
            args: {
                id: '1',
                createdWhen: now,
                user: this.deps.firebaseUserId,
                createdByDevice:
                    this.deps.firebaseDeviceId ?? this.deps.deviceId,
                collection,
                objectId: (object as any).id,
                action: DataUsageAction.Create,
            },
        })
        await this.deps.storageManager
            .operation('executeBatch', analyticsBatch)
            .catch(() => {
                // TODO: Failing to write analytics shouldn't block sync,
                // but something useful should happen
            })

        return object
    }

    async findOrCreate<T = any>(
        collection: string,
        where: any,
        defaults: any = {},
        options?: { changeInfo?: any; skipDataChange?: boolean },
    ): Promise<{ created: boolean; object: any }> {
        // If there's any empty fields, they need to be filtered out before the .findOne
        const whereCloned = { ...where }
        for (const param in whereCloned) {
            if (!whereCloned[param]) {
                delete whereCloned[param]
            }
        }

        const existing = await this.findOne<T>(collection, whereCloned)
        if (existing) {
            return { created: false, object: existing }
        }
        return {
            created: true,
            object: await this.create<T>(
                collection,
                { ...where, ...defaults },
                options,
            ),
        }
    }

    buildUpdateBatchOperation = (
        collection: string,
        id: AutoPk,
        updates: any,
        now?: number,
    ) => ({
        operation: 'updateObjects' as const,
        collection,
        where: { id, user: this.deps.userId },
        updates: {
            updatedWhen: now ?? this.deps.getNow(),
            ...updates,
            user: this.deps.userId,
        },
    })

    buildDeleteBatchOperation = (collection: string, where: any) => ({
        operation: 'deleteObjects' as const,
        collection,
        where: { ...where, user: this.deps.userId },
    })

    async updateById(
        collection: string,
        id: AutoPk,
        updates: any,
        options?: { changeInfo?: any; skipDataChange?: boolean },
    ) {
        this.userDataWriteCount += 1
        const now = this.deps.getNow()
        const batch: OperationBatch = [
            this.buildUpdateBatchOperation(collection, id, updates, now),
        ]

        if (!options?.skipDataChange) {
            batch.push({
                placeholder: 'update-entry',
                operation: 'createObject',
                collection: 'personalDataChange',
                args: maybeWith(
                    {
                        createdWhen: now,
                        user: this.deps.userId,
                        createdByDevice: this.deps.deviceId,
                        type: DataChangeType.Modify,
                        collection,
                        objectId: id,
                    },
                    {
                        info: options?.changeInfo,
                    },
                ),
            })
        }

        await this.deps.personalStorageManager.operation('executeBatch', batch)
    }

    async deleteById(
        collection: string,
        id: AutoPk,
        changeInfo?: any,
        options?: { decreaseBlockCount?: boolean },
    ) {
        this.userDataWriteCount += 1
        await this.deleteMany([
            {
                collection,
                id,
                changeInfo,
                decreaseBlockCount: options?.decreaseBlockCount ?? false,
            },
        ])
    }

    async deleteMany(references: DeleteReference[]) {
        this.userDataWriteCount += 1
        const personalBatch: OperationBatch = []
        const analyticsBatch: OperationBatch = []

        let blockStats: { id?: AutoPk; usedBlocks: number }

        for (const [index, reference] of references.entries()) {
            personalBatch.push({
                placeholder: `deletion-${index}`,
                operation: 'deleteObjects',
                collection: reference.collection,
                where: {
                    user: this.deps.userId,
                    id: reference.id,
                },
            })
            const now = this.deps.getNow()
            personalBatch.push({
                placeholder: `entry-${index}`,
                operation: 'createObject',
                collection: 'personalDataChange',
                args: maybeWith(
                    {
                        user: this.deps.userId,
                        createdWhen: now,
                        createdByDevice: this.deps.deviceId,
                        type: DataChangeType.Delete,
                        collection: reference.collection,
                        objectId: reference.id,
                    },
                    {
                        info: reference.changeInfo,
                    },
                ),
            })
            analyticsBatch.push({
                placeholder: `usage-${index}`,
                operation: 'createObject',
                collection: 'personalUsageEntry',
                args: {
                    id: index.toString(),
                    user: this.deps.userId,
                    createdWhen: now,
                    createdByDevice: this.deps.deviceId,
                    action: DataUsageAction.Delete,
                    collection: reference.collection,
                    objectId: reference.id,
                },
            })
            if (reference.decreaseBlockCount) {
                if (!blockStats) {
                    blockStats = await this.deps.personalStorageManager
                        .collection('personalBlockStats')
                        .findObject({
                            user: this.deps.userId,
                        })
                    if (blockStats) {
                        blockStats.usedBlocks -= 1
                    } else {
                        blockStats = { usedBlocks: 0 }
                    }
                } else {
                    blockStats.usedBlocks -= 1
                }

                blockStats.usedBlocks = Math.max(0, blockStats.usedBlocks)
            }
        }
        if (blockStats && blockStats.id) {
            const operation: BatchOperation = {
                placeholder: 'block-count',
                operation: 'updateObjects',
                collection: 'personalBlockStats',
                where: { user: this.deps.userId, id: blockStats.id },
                updates: { usedBlocks: blockStats.usedBlocks, lastChange: -1 },
            }
            personalBatch.push(operation)
            analyticsBatch.push(operation)
        }
        await Promise.all([
            this.deps.personalStorageManager.operation(
                'executeBatch',
                personalBatch,
            ),
            this.deps.personalStorageManager
                .operation('executeBatch', analyticsBatch)
                .catch(() => {
                    // TODO: Failing to write analytics shouldn't block sync,
                    // but something useful should happen
                }),
        ])
    }

    async findTagAssociatedData(normalizedUrl: string): Promise<{
        objectId?: string
        collection: 'personalAnnotation' | 'personalContentMetadata'
    }> {
        const annotationId = extractIdFromAnnotationUrl(normalizedUrl)
        if (annotationId == null) {
            const { contentMetadata } =
                await this.findContentMetadataByNormalizedUrl(normalizedUrl)
            return {
                objectId: contentMetadata?.id,
                collection: 'personalContentMetadata',
            }
        }

        const annotation = await this.findOne('personalAnnotation', {
            localId: annotationId,
        })

        return {
            objectId: annotation?.id,
            collection: 'personalAnnotation',
        }
    }
}

export async function createUploadStorageUtils(
    dependencies: UploadStorageDependencies,
) {
    const personalStorageManager = await selectStorageManager(dependencies)
    return new UploadStorageUtils({
        ...dependencies,
        personalStorageManager,
    })
}

export async function createDownloadStorageUtils(
    dependencies: DownloadStorageDependencies,
) {
    const personalStorageManager = await selectStorageManager(dependencies)
    return new DownloadStorageUtils({
        ...dependencies,
        personalStorageManager,
    })
}

async function selectStorageManager(dependencies: DownloadStorageDependencies) {
    if (!dependencies.useSql) {
        return dependencies.storageManager
    }
    return (
        (await dependencies.getSqlStorageMananager?.()) ??
        dependencies.storageManager
    )
}

function maybeWith(object: any, extras: any) {
    for (const [key, value] of Object.entries(extras)) {
        if (typeof value !== 'undefined' && value !== null) {
            object[key] = value
        }
    }

    return object
}
