/** @jest-environment jsdom */
import React from 'react'
import { render } from '@testing-library/react'

const fakeEditor = {
    isDestroyed: false,
    state: { doc: { textContent: '' }, selection: { anchor: 1 } },
    view: { dom: { addEventListener: jest.fn() } },
    schema: { marks: { highlight: { create: jest.fn() } } },
    commands: {
        focus: jest.fn(),
        setContent: jest.fn(),
        clearContent: jest.fn(),
    },
    chain: jest.fn(() => ({
        insertContent: jest.fn().mockReturnThis(),
        insertContentAt: jest.fn().mockReturnThis(),
        setTextSelection: jest.fn().mockReturnThis(),
        focus: jest.fn().mockReturnThis(),
        setImage: jest.fn().mockReturnThis(),
        run: jest.fn(),
    })),
    getHTML: jest.fn(() => ''),
    setOptions: jest.fn(),
}

const useEditor = jest.fn((options: any) => {
        React.useEffect(() => {
            options.onCreate?.({ editor: fakeEditor })
        }, [])
        return fakeEditor
    })

jest.mock('@tiptap/react', () => ({
    useEditor,
    EditorContent: () => <div data-testid="editor-content" />,
    Mark: { create: () => ({}) },
    Extension: { create: () => ({}) },
}))

const extension = {
    configure: jest.fn(() => ({})),
    extend: jest.fn(() => ({})),
}
for (const moduleName of [
    '@tiptap/starter-kit',
    '@tiptap/extension-typography',
    '@tiptap/extension-placeholder',
    '@tiptap/extension-link',
    '@tiptap/extension-table',
    '@tiptap/extension-table-cell',
    '@tiptap/extension-table-header',
    '@tiptap/extension-table-row',
    '@tiptap/extension-code-block',
    '@tiptap/extension-heading',
    '@tiptap/extension-highlight',
    '@tiptap/extension-image',
    '@tiptap/extension-dropcursor',
]) {
    jest.mock(moduleName, () => ({ __esModule: true, default: extension, Table: extension }))
}

jest.mock('styled-components', () => {
    const React = require('react')
    const makeStyled = (tag: any) => {
        const styledComponent = (...args: any[]) => {
            if (Array.isArray(args[0])) {
                return (props: any) => {
                    const {
                        isEditable,
                        truncateEditor,
                        promptPlaceholder,
                        isEmpty,
                        defaultMinimized,
                        ...domProps
                    } = props
                    return React.createElement(tag, domProps, props.children)
                }
            }
            return React.createElement(tag, args[0], args[0]?.children)
        }
        return styledComponent
    }
    const styled = new Proxy(makeStyled, {
        get: (_target, property) => makeStyled(property),
    })
    return {
        __esModule: true,
        default: styled,
        css: () => '',
        keyframes: () => '',
    }
})
jest.mock('marked', () => ({ marked: { parseInline: (value: string) => value, parse: (value: string) => value, use: jest.fn(), Renderer: class {} } }))
jest.mock('lodash/debounce', () => (fn: Function) => fn)
jest.mock('@worldbrain/memex-common/ts/common-ui/components/icon', () => () => null)
jest.mock('@worldbrain/memex-common/ts/common-ui/components/tooltip-box', () => ({ TooltipBox: ({ children }: any) => <>{children}</> }))
jest.mock('@worldbrain/memex-common/ts/common-ui/components/popout-box', () => ({ PopoutBox: ({ children }: any) => <>{children}</> }))
jest.mock('@worldbrain/memex-common/ts/common-ui/components/text-field', () => () => null)
jest.mock('@worldbrain/memex-common/ts/editor/components/QuickTutorial', () => () => null)
jest.mock('@worldbrain/memex-common/ts/editor/extensions/imageUpload', () => ({ TipTapCustomImage: () => ({}) }))
jest.mock('@worldbrain/memex-common/ts/editor/extensions/noNewLine', () => ({ NoNewLine: {} }))
jest.mock('@worldbrain/memex-common/ts/editor/extensions/wikiLinks', () => ({ WikiLinks: {} }))
jest.mock('@worldbrain/memex-common/ts/common-ui/utils/interceptVideoLinks', () => ({ interceptLinks: jest.fn() }))
jest.mock('@worldbrain/memex-common/ts/editor/utils', () => ({ getAnnotationVideoLink: () => '', getVideoLinkInfo: () => ({}) }))
jest.mock('@worldbrain/memex-common/ts/annotations/replaceImgSrcWithCloudAddressBrowser', () => ({ __esModule: true, default: (value: string) => value, replaceImgSrcWithRemoteIdBrowser: (value: string) => value }))

import MemexEditor from '@worldbrain/memex-common/ts/editor'

test('editor readiness survives a parent rerender after creation', async () => {
    let instance: any
    const props: any = {
        markdownContent: '',
        editable: true,
        getRootElement: () => document.body,
        imageSupport: { generateImageId: jest.fn(), uploadImage: jest.fn() },
        openImageInPreview: jest.fn(),
        setEditorInstanceRef: (value: any) => (instance = value),
        onContentUpdate: jest.fn(),
        setDebouncingSaveBlock: jest.fn(),
    }

    const view = render(<MemexEditor {...props} />)
    expect(useEditor).toHaveBeenCalledWith(
        expect.objectContaining({ immediatelyRender: false }),
    )
    view.rerender(<MemexEditor {...props} markdownContent="typed" />)

    await expect(instance.checkIfHasContent()).resolves.toBe(false)
})


