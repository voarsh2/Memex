import expect from 'expect'
import { UserReference } from '../web-interface/types/users'
import { createMemoryServerStorage } from '../storage/server'
import { SharedListReference } from '../content-sharing/types'
import { PublicApiService } from './service'
import { CreatePersonalKeyResult } from './types'
import { authenticatePersonalApiKey } from './utils'
import { handleApiRequest } from './api'
import { AutoPk } from '../storage/types'
import {
    ContentLocatorFormat,
    ContentLocatorType,
    LocationSchemeType,
} from '../personal-cloud/storage/types'
import { createUploadStorageUtils } from '../personal-cloud/backend/translation-layer/storage-utils'
import { ApiRequest } from './api-types'

async function setupTest() {
    const userReference: UserReference = {
        type: 'user-reference' as const,
        id: 'test-user',
    }
    const serverStorage = await createMemoryServerStorage()
    let generatedKeys = 0
    const apiService = new PublicApiService({
        storageModules: serverStorage.modules,
        generateKey: () => `key-${++generatedKeys}`,
        getCurrentUserId: async () => userReference.id,
    })
    let key: Extract<CreatePersonalKeyResult, { error: null }> | null = null
    const apiRequest = async (request: ApiRequest) => {
        if (!key) {
            key = (await apiService.createPersonalKey({
                label: 'test label',
            })) as Extract<CreatePersonalKeyResult, { error: null }>
        }
        return handleApiRequest({
            storageManager: serverStorage.manager,
            apiStorage: serverStorage.modules.publicApi,
            providedKey: key,
            request,
            autoPkType: 'number',
        })
    }
    return { userReference, serverStorage, apiService, apiRequest }
}

describe('API', () => {
    it('should manage API keys', async () => {
        const { apiService, serverStorage, userReference } = await setupTest()
        const createResult = (await apiService.createPersonalKey({
            label: 'test label',
        })) as Extract<CreatePersonalKeyResult, { error: null }>
        expect(createResult).toEqual({
            error: null,
            id: expect.any(Number),
            secretPlain: 'key-1',
        })
        const expectedKey = {
            id: expect.any(Number),
            createdWhen: expect.any(Number),
            secretHash: expect.stringMatching(/^\$argon2id\$v=/),
            label: 'test label',
            user: userReference.id,
        }
        expect(await apiService.getPersonalKeys()).toEqual({
            error: null,
            keys: [expectedKey],
        })
        const secondCreateResult = (await apiService.createPersonalKey({
            label: 'test label',
        })) as Extract<CreatePersonalKeyResult, { error: null }>
        await apiService.deletePersonalKey({ id: secondCreateResult.id })
        expect(await apiService.getPersonalKeys()).toEqual({
            error: null,
            keys: [expectedKey],
        })
        expect({
            authenticated: await authenticatePersonalApiKey({
                apiStorage: serverStorage.modules.publicApi,
                providedKey: {
                    id: createResult.id,
                    secretPlain: createResult.secretPlain,
                },
            }),
        }).toEqual({ authenticated: userReference })
        expect({
            authenticated: await authenticatePersonalApiKey({
                apiStorage: serverStorage.modules.publicApi,
                providedKey: {
                    id: 'wrong key id',
                    secretPlain: createResult.secretPlain,
                },
            }),
        }).toEqual({ authenticated: null })
        expect({
            authenticated: await authenticatePersonalApiKey({
                apiStorage: serverStorage.modules.publicApi,
                providedKey: {
                    id: createResult.id,
                    secretPlain: 'wrong secret',
                },
            }),
        }).toEqual({ authenticated: null })
    })

    it('should get spaces', async () => {
        const { apiRequest, serverStorage, userReference } = await setupTest()
        const sharedListReferences: Array<SharedListReference> = []
        for (const index of Array(2).keys()) {
            sharedListReferences.push(
                await serverStorage.modules.contentSharing.createSharedList({
                    userReference,
                    listData: {
                        title: `Shared list ${index}`,
                    },
                }),
            )
        }
        for (const index of Array(4).keys()) {
            const listReference =
                sharedListReferences[index % sharedListReferences.length]
            const normalizedUrl = `test.com/list-${listReference.id}/index-${index}`
            await serverStorage.modules.contentSharing.createListEntries({
                userReference,
                listReference,
                listEntries: [
                    {
                        createdWhen: index,
                        normalizedUrl,
                        originalUrl: `https://www.${normalizedUrl}`,
                        entryTitle: `Entry ${listReference.id}, page ${index}`,
                    },
                ],
            })
            const localAnnotationId = `local-${index}`
            const {
                sharedAnnotationReferences,
            } = await serverStorage.modules.contentSharing.createAnnotations({
                creator: userReference,
                listReferences: [listReference],
                annotationsByPage: {
                    [normalizedUrl]: [
                        {
                            createdWhen: index,
                            localId: localAnnotationId,
                            comment: `Annotation ${normalizedUrl}`,
                        },
                    ],
                },
            })
            await serverStorage.modules.contentConversations.createReply({
                userReference,
                pageCreatorReference: userReference,
                annotationReference:
                    sharedAnnotationReferences[localAnnotationId],
                normalizedPageUrl: normalizedUrl,
                sharedListReference: listReference,
                previousReplyReference: null,
                reply: {
                    content: `Reply ${normalizedUrl}`,
                },
            })
        }
        // console.log(
        //     JSON.stringify(
        //         await apiRequest({
        //             path: '/shared/space/get',
        //             method: 'GET',
        //             params: {
        //                 spaceId: sharedListReferences[0].id as string,
        //                 // withPages: true,
        //                 // maxPageCount: 1,
        //                 // pagesToWhen: 2,
        //                 // withAnnotations: true,
        //                 // withReplies: true,
        //             },
        //         }),
        //         null,
        //         4,
        //     ),
        // )
    })

    it('should query personal pages', async () => {
        const { apiRequest, serverStorage, userReference } = await setupTest()
        const storageUtils = await createUploadStorageUtils({
            deviceId: 1,
            storageManager: serverStorage.manager,
            getNow: () => Date.now(),
            userId: userReference.id,
            autoPkType: 'number',
        })
        const listIds: Array<AutoPk> = []
        for (const index of Array(2).keys()) {
            const list = await storageUtils.create('personalList', {
                name: `List ${index}`,
                localId: `local-list-${index}`,
                isDeletable: true,
                isNestable: true,
            })
            listIds.push(list.id)
        }
        for (const index of Array(4).keys()) {
            const normalizedPageUrl = `test.com/page-${index}`
            const canonicalUrl = `https://www.${normalizedPageUrl}`
            const contentMetadata = await storageUtils.create(
                'personalContentMetadata',
                {
                    canonicalUrl,
                    title: `Test page ${index}`,
                },
            )
            await storageUtils.create('personalContentLocator', {
                personalContentMetadata: contentMetadata.id,
                locationType: ContentLocatorType.Remote,
                locationScheme: LocationSchemeType.NormalizedUrlV1,
                format: ContentLocatorFormat.HTML,
                location: normalizedPageUrl,
                originalLocation: canonicalUrl,
                version: 0,
                valid: true,
                primary: true,
                contentSize: null,
                fingerprint: null,
                lastVisited: 0,
                localId: null,
            })
            await storageUtils.create('personalAnnotation', {
                personalContentMetadata: contentMetadata.id,
                body: `Annotation body ${index}`,
                comment: `Annotation comment ${index}`,
            })
            await storageUtils.create('personalListEntry', {
                personalContentMetadata: contentMetadata.id,
                personalList: listIds[index % 2],
            })
        }
        // console.log(
        //     JSON.stringify(
        //         await apiRequest({
        //             path: '/personal/content/list',
        //             method: 'GET',
        //             params: {
        //                 withSpaceEntries: true,
        //             },
        //         }),
        //         null,
        //         4,
        //     ),
        // )
        // console.log(
        //     JSON.stringify(
        //         await apiRequest({
        //             path: '/personal/space/list',
        //             method: 'GET',
        //             params: {},
        //         }),
        //         null,
        //         4,
        //     ),
        // )
    })
})
