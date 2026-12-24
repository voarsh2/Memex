/** @jest-environment jsdom */
import extractTerms from '@worldbrain/memex-stemmer/ts'
import { processCommentForImageUpload } from '@worldbrain/memex-common/ts/annotations/processCommentForImageUpload'

const picture = 'data:image/png;base64,iVBORw0KGgo+AAAA/NSUhEUg=='
const note = `<p>see this</p><img src="${picture}" remoteid="UPLOADED_IMAGES-1">`

describe('pictures pasted into notes', () => {
    it('are kept in the note while there is nowhere to upload them', () => {
        const uploadImage = jest.fn()
        const saved = processCommentForImageUpload(
            note,
            'memex.test',
            'memex.test/#1',
            { uploadImage },
        )
        expect(saved).toContain(picture)
        expect(uploadImage).not.toHaveBeenCalled()
    })

    it('do not end up in the search terms', () => {
        expect([...extractTerms(`lovely picture ${picture}`)]).toEqual([
            'lovely',
            'picture',
        ])
    })
})
