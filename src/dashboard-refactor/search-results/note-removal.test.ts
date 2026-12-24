import { makeSingleDeviceUILogicTestFactory } from 'src/tests/ui-logic-tests'
import { setupTest } from '../logic.test.util'
import * as DATA from '../logic.test.data'
import { PAGE_SEARCH_DUMMY_DAY } from '../constants'

describe('Dashboard note removal', () => {
    // The dashboard logic expects a page to run in
    beforeAll(() => {
        Object.assign(globalThis, {
            window: globalThis,
            location: { href: 'http://localhost/options.html' },
            history: { replaceState: () => {} },
        })
    })

    const it = makeSingleDeviceUILogicTestFactory()
    const pageId = DATA.PAGE_1.normalizedUrl
    const noteId = DATA.NOTE_1.url
    // Result pages are keyed by a result ID, which is not the page's ID
    const resultId = `0-${pageId}`

    async function setupWithNote(device) {
        const { searchResults, annotationsCache } = await setupTest(device, {
            runInitLogic: true,
        })
        const day = PAGE_SEARCH_DUMMY_DAY
        searchResults.processMutation({
            searchResults: {
                results: {
                    $set: {
                        [day]: {
                            day,
                            pages: {
                                allIds: [resultId],
                                byId: {
                                    [resultId]: {
                                        pageId,
                                        noteIds: { user: [noteId] },
                                        notesType: 'user',
                                    } as any,
                                },
                            },
                        },
                    },
                },
                noteData: {
                    $set: {
                        allIds: [noteId],
                        byId: { [noteId]: DATA.NOTE_1 as any },
                    },
                },
                pageData: {
                    $set: {
                        allIds: [pageId],
                        byId: {
                            [pageId]: {
                                ...DATA.PAGE_1,
                                totalAnnotationCount: 1,
                            } as any,
                        },
                    },
                },
            },
        })
        const state = () => searchResults.state.searchResults
        const expectNoteGone = () => {
            const results = state().results[day].pages.byId[resultId]
            expect(results.noteIds.user).toEqual([])
            expect(state().noteData.allIds).toEqual([])
            expect(state().pageData.byId[pageId].totalAnnotationCount).toEqual(0)
        }
        return { searchResults, annotationsCache, expectNoteGone }
    }

    it('follows a note removed by the notes sidebar', async ({ device }) => {
        const { annotationsCache, expectNoteGone } = await setupWithNote(device)
        annotationsCache.addAnnotation({
            localId: noteId,
            normalizedPageUrl: pageId,
            localListIds: [],
            comment: 'a note',
        } as any)

        annotationsCache.removeAnnotation({ localId: noteId })

        expectNoteGone()
    })

    for (const openInSidebar of [true, false]) {
        it(`counts a deletion from the list once, note ${
            openInSidebar ? 'also' : 'not'
        } in the sidebar`, async ({ device }) => {
            const { searchResults, annotationsCache, expectNoteGone } =
                await setupWithNote(device)
            if (openInSidebar) {
                annotationsCache.addAnnotation({
                    localId: noteId,
                    normalizedPageUrl: pageId,
                    localListIds: [],
                    comment: 'a note',
                } as any)
            }

            await searchResults.processEvent('setDeletingNoteArgs', {
                noteId,
                pageResultId: resultId,
                day: PAGE_SEARCH_DUMMY_DAY,
            })
            await searchResults.processEvent('confirmNoteDelete', null)

            expectNoteGone()
            expect(annotationsCache.getAnnotationByLocalId(noteId)).toEqual(null)
        })
    }
})
