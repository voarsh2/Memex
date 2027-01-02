import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { ThemeProvider } from 'styled-components'
import { ProgressStatus } from './ProgressStatus'

const testTheme = {
    colors: {
        greyScale1: '#111',
        greyScale3: '#333',
        greyScale5: '#555',
        prime1: '#0f0',
    },
}

describe('ProgressStatus', () => {
    it('renders a clamped saved-position progressbar accessibly', () => {
        const markup = renderToStaticMarkup(
            <ThemeProvider theme={testTheme as any}>
                <ProgressStatus
                    label="Reading completed"
                    testId="reading-status"
                    positionRatio={1.4}
                />
            </ThemeProvider>,
        )

        expect(markup).toContain('data-testid="reading-status"')
        expect(markup).toContain('role="progressbar"')
        expect(markup).toContain('aria-label="Saved position"')
        expect(markup).toContain('aria-valuenow="100"')
        expect(markup).toContain('aria-valuetext="100% saved position"')
        expect(markup).toContain('width:100%')
    })

    it('omits a progressbar when no saved position is known', () => {
        const markup = renderToStaticMarkup(
            <ThemeProvider theme={testTheme as any}>
                <ProgressStatus
                    label="Watching from the beginning"
                    testId="video-status"
                    positionRatio={Number.NaN}
                />
            </ThemeProvider>,
        )

        expect(markup).not.toContain('role="progressbar"')
    })
})
