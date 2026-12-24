import React from 'react'
import { createRoot, Root } from 'react-dom/client'
import { StyleSheetManager, ThemeProvider } from 'styled-components'
import type { MemexThemeVariant } from '@worldbrain/memex-common/ts/common-ui/styles/types'
import {
    loadThemeVariant,
    theme,
} from 'src/common-ui/components/design-library/theme'
import type { DashboardDependencies } from 'src/dashboard-refactor/types'
import { DashboardContainer } from 'src/dashboard-refactor'
import { InPageSearchModal } from '@worldbrain/memex-common/ts/common-ui/components/inPage-search-modal'
import {
    createInPageUI,
    destroyInPageUI,
    unmountInPageUI,
} from 'src/in-page-ui/utils'

type RootProps = Omit<DashboardDependencies, 'theme' | 'openSpaceInWebUI'> & {
    rootEl: HTMLElement
    shadowRoot: ShadowRoot
    root: Root
}

interface RootState {
    themeVariant: MemexThemeVariant | null
}

class Root extends React.PureComponent<RootProps, RootState> {
    state: RootState = { themeVariant: null }

    async componentDidMount() {
        this.setState({
            themeVariant: await loadThemeVariant(),
        })
    }

    private removeRoot = () => {
        unmountInPageUI(this.props.rootEl, this.props.shadowRoot, this.props.root)
        destroyInPageUI('search-display')
    }

    render() {
        if (!this.state.themeVariant) {
            return null
        }
        const { rootEl, shadowRoot, ...props } = this.props
        const memexTheme = theme({ variant: this.state.themeVariant })

        return (
            <StyleSheetManager enableVendorPrefixes target={shadowRoot as any}>
                <ThemeProvider theme={memexTheme}>
                    <InPageSearchModal
                        closeComponent={this.removeRoot}
                        getPortalRoot={() => rootEl}
                        positioning="centerCenter"
                        blockedBackground
                        instaClose
                    >
                        <DashboardContainer
                            {...props}
                            inPageMode
                            theme={memexTheme}
                            getRootElement={() => rootEl}
                            onResultSelect={(exportedResultText) => null}
                            closeInPageMode={this.removeRoot}
                            openSettings={() => {
                                this.props.bgScriptBG.openOptionsTab({
                                    query: 'settings',
                                })
                            }}
                        />
                    </InPageSearchModal>
                </ThemeProvider>
            </StyleSheetManager>
        )
    }
}

export type SearchDisplayProps = Omit<
    RootProps,
    'rootEl' | 'shadowRoot' | 'inPageMode'
>

export const renderSearchDisplay = (props: SearchDisplayProps): void => {
    const mount = createInPageUI('search-display')
    const root = createRoot(mount.rootElement)
    root.render(
        <Root
            rootEl={mount.rootElement}
            shadowRoot={mount.shadowRoot}
            root={root}
            {...props}
        />,
    )
}
