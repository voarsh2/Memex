import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { ServerStyleSheet, ThemeProvider } from 'styled-components'
import { FooterBar } from './page-result-footer'

function styles(props: {
    hasSpaces: boolean
    hasProgress: boolean
    shouldShow?: boolean
    inFocus?: boolean
}) {
    const sheet = new ServerStyleSheet()
    try {
        renderToStaticMarkup(sheet.collectStyles(
            <ThemeProvider theme={{ colors: { black: '#000000' } }}>
                <FooterBar
                    $shouldShow={props.shouldShow ?? false}
                    $inFocus={props.inFocus ?? false}
                    $hasSpaces={props.hasSpaces}
                    $hasProgress={props.hasProgress}
                >
                    Actions
                </FooterBar>
            </ThemeProvider>,
        ))
        return sheet.getStyleTags()
    } finally {
        sheet.seal()
    }
}

describe('dashboard hover footer layout', () => {
    it.each([false, true])(
        'keeps the hover footer in flow with progress, whether Space chips exist (%s)',
        hasSpaces => {
            const css = styles({ hasSpaces, hasProgress: true, shouldShow: true })
            expect(css).toContain('position:relative')
            expect(css).toContain('display:flex')
            expect(css).toContain('margin-top:0')
            expect(css).not.toContain('animation:')
        },
    )

    it('also keeps keyboard-focus actions below progress without Space chips', () => {
        const css = styles({ hasSpaces: false, hasProgress: true, inFocus: true })
        expect(css).toContain('position:relative')
        expect(css).toContain('display:flex')
    })

    it('retains overlay layout for a plain card without metadata', () => {
        expect(styles({
            hasSpaces: false, hasProgress: false, shouldShow: true,
        })).toContain('position:absolute')
    })

    it('does not create a spacer footer while unhovered', () => {
        expect(styles({ hasSpaces: false, hasProgress: true }))
            .toContain('display:none')
    })
})
