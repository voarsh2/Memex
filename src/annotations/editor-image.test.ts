/**
 * @jest-environment jsdom
 */
import { Editor } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import { TipTapCustomImage } from '@worldbrain/memex-common/ts/editor/extensions/imageUpload'

function setup(content: string) {
    const uploaded: string[] = []
    const editor = new Editor({
        content,
        extensions: [
            StarterKit,
            TipTapCustomImage(
                async () => 'id',
                async ({ image }) => {
                    uploaded.push(image as string)
                    return undefined
                },
                false,
                async () => {},
            ),
        ],
    })
    return { editor, uploaded }
}

describe('note editor images', () => {
    for (const content of ['', '<p>1:05</p>']) {
        it(`adds an image to a note reading "${content}"`, () => {
            const { editor, uploaded } = setup(content)
            editor.commands.focus('end')
            editor.commands.setImage({
                src: 'data:image/png;base64,AAAA',
                remoteid: 'id',
            })
            expect(editor.getHTML()).toContain(
                'src="data:image/png;base64,AAAA"',
            )
            // What was written stays whole
            expect(editor.getHTML().startsWith(content)).toBe(true)
            expect(uploaded).toEqual(['data:image/png;base64,AAAA'])
            editor.destroy()
        })

        it(`keeps the image in a note reading "${content}" as more is added`, () => {
            const { editor } = setup(content)
            editor.commands.focus('end')
            // As the add-by-address box does
            editor
                .chain()
                .setImage({ src: 'data:,one', remoteid: '1' })
                .insertContent([{ type: 'paragraph' }])
                .run()
            // As an empty AI chat box does, and then typing
            editor.commands.setImage({ src: 'data:,two', remoteid: '2' })
            editor.commands.insertContent('<p>Extract the text</p>')
            editor.commands.setImage({ src: 'data:,three', remoteid: '3' })
            editor.commands.insertContent('typed')

            const html = editor.getHTML()
            for (const expected of ['one', 'two', 'three']) {
                expect(html).toContain(`src="data:,${expected}"`)
            }
            expect(html).toContain('Extract the text')
            expect(html).toContain('typed')
            editor.destroy()
        })
    }
})
