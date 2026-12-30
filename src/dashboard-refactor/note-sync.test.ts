import { makeSingleDeviceUILogicTestFactory } from 'src/tests/ui-logic-tests'
import { setupTest } from './logic.test.util'
import {
    getInitialNoteResultState,
    getInitialPageResultState,
} from './search-results/util'

// It reads the comment's HTML with browser parsers, which node lacks
jest.mock(
    '@worldbrain/memex-common/ts/annotations/processCommentForImageUpload',
    () => ({ processCommentForImageUpload: (comment: string) => comment }),
)

const PAGE = 'memex.test/a'
const NOTE = PAGE + '/#1'

describe('Dashboard results and the annotations cache', () => {
    const it = makeSingleDeviceUILogicTestFactory()

    async function setup(device) {
        // The harness expects these, which the node test environment lacks
        Object.assign(globalThis, {
            window: globalThis,
            location: new URL('https://memex.test/'),
            history: { replaceState: () => {} },
        })
        const { searchResults, annotationsCache, logic } =
            await setupTest(device)
        // Not all of init, which starts syncing
        logic['listenToCache']()
        await device.storageManager.collection('annotations').createObject({
            url: NOTE,
            pageUrl: PAGE,
            comment: 'before',
            createdWhen: new Date(1000),
        })
        const { unifiedId } = annotationsCache.addAnnotation({
            localId: NOTE,
            normalizedPageUrl: PAGE,
            comment: 'before',
            createdWhen: 1000,
            lastEdited: 1000,
            privacyLevel: 0,
            unifiedListIds: [],
            localListIds: [],
        })
        searchResults.processMutation({
            searchResults: {
                pageData: {
                    byId: {
                        $set: {
                            [PAGE]: {
                                totalAnnotationCount: 1,
                                lists: [],
                            } as any,
                        },
                    },
                },
                noteData: {
                    byId: {
                        $set: {
                            [NOTE]: {
                                ...getInitialNoteResultState(),
                                url: NOTE,
                                pageUrl: PAGE,
                                comment: 'before',
                                color: 'default',
                                tags: [],
                                lists: [],
                                displayTime: 1000,
                                editNoteForm: {
                                    inputValue: 'after',
                                    tags: [],
                                } as any,
                            },
                        },
                    },
                },
                results: {
                    $set: {
                        [-1]: {
                            day: -1,
                            pages: {
                                allIds: ['0-' + PAGE],
                                byId: {
                                    ['0-' + PAGE]: getInitialPageResultState(
                                        PAGE,
                                        '0-' + PAGE,
                                        [NOTE],
                                        false,
                                    ),
                                },
                            },
                        },
                    },
                },
            },
        })
        const results = () => searchResults.state.searchResults
        return { searchResults, annotationsCache, unifiedId, results }
    }

    it('tells the cache of a note edited in the results', async ({
        device,
    }) => {
        const { searchResults, annotationsCache, unifiedId } =
            await setup(device)
        await searchResults.processEvent('saveNoteEdit', {
            noteId: NOTE,
            shouldShare: false,
            mainBtnPressed: true,
        })
        expect(annotationsCache.annotations.byId[unifiedId].comment).toEqual(
            'after',
        )
    })

    it('shows a note edited in the sidebar', async ({ device }) => {
        const { annotationsCache, unifiedId, results } = await setup(device)
        annotationsCache.updateAnnotation({
            ...annotationsCache.annotations.byId[unifiedId],
            comment: 'from the sidebar',
        })
        expect(results().noteData.byId[NOTE].comment).toEqual(
            'from the sidebar',
        )
    })

    it('saves what the sidebar wrote, not what the editor held', async ({
        device,
    }) => {
        const { searchResults, annotationsCache, unifiedId, results } =
            await setup(device)
        annotationsCache.updateAnnotation(
            {
                ...annotationsCache.annotations.byId[unifiedId],
                comment: 'from the sidebar',
                privacyLevel: 200,
            },
            { updateLastEditedTimestamp: true, now: 5000 },
        )
        expect(results().noteData.byId[NOTE]).toMatchObject({
            isShared: true,
            displayTime: 5000,
        })
        await searchResults.processEvent('saveNoteEdit', {
            noteId: NOTE,
            shouldShare: false,
            mainBtnPressed: true,
        })
        expect(annotationsCache.annotations.byId[unifiedId].comment).toEqual(
            'from the sidebar',
        )
        expect(
            annotationsCache.annotations.byId[unifiedId].lastEdited,
        ).toBeGreaterThan(5000)
    })

    it('keeps sharing changed in the results through a later update', async ({
        device,
    }) => {
        const { searchResults, annotationsCache, unifiedId, results } =
            await setup(device)
        await searchResults.processEvent('updateNoteShareInfo', {
            noteId: NOTE,
            privacyLevel: 200,
        } as any)
        annotationsCache.updateAnnotation({
            ...annotationsCache.annotations.byId[unifiedId],
            comment: 'later',
        })
        expect(results().noteData.byId[NOTE].isShared).toBe(true)
    })

    it('counts a note added in the sidebar', async ({ device }) => {
        const { annotationsCache, results } = await setup(device)
        annotationsCache.addAnnotation({
            localId: PAGE + '/#2',
            normalizedPageUrl: PAGE,
            comment: 'new',
            pageVersionId: 'copy-1',
            createdWhen: 2000,
            lastEdited: 2000,
            privacyLevel: 0,
            unifiedListIds: [],
            localListIds: [],
        })
        expect(results().pageData.byId[PAGE].totalAnnotationCount).toEqual(2)
        expect(
            results().results[-1].pages.byId['0-' + PAGE].noteIds.user,
        ).toEqual([NOTE, PAGE + '/#2'])
        expect(results().noteData.byId[PAGE + '/#2'].pageVersionId).toEqual(
            'copy-1',
        )
    })

    it('marks a Space as shared once it has been', async ({ device }) => {
        const { searchResults, annotationsCache } = await setup(device)
        const { unifiedId } = annotationsCache.addList({
            name: 'a',
            localId: 1,
            type: 'user-list',
            unifiedAnnotationIds: [],
            hasRemoteAnnotationsToLoad: false,
        })
        await searchResults.processEvent('setListRemoteId', {
            listId: unifiedId,
            remoteId: 'remote-1',
        })
        expect(
            searchResults.state.listsSidebar.lists.byId[unifiedId].remoteId,
        ).toEqual('remote-1')
    })
})
