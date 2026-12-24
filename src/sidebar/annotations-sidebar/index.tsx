import * as React from 'react'
import * as ReactDOM from 'react-dom/client'
import { StyleSheetManager, ThemeProvider } from 'styled-components'

import {
    loadThemeVariant,
    theme,
} from 'src/common-ui/components/design-library/theme'
import {
    AnnotationsSidebarInPage,
    Props as AnnotationsSidebarDependencies,
} from './containers/AnnotationsSidebarInPage'
import { InPageUIRootMount } from 'src/in-page-ui/types'
import {
    MemexTheme,
    MemexThemeVariant,
} from '@worldbrain/memex-common/ts/common-ui/styles/types'

interface RootProps {
    mount: InPageUIRootMount
    dependencies: Omit<
        AnnotationsSidebarDependencies,
        'sidebarContext' | 'theme'
    >
}
interface RootState {
    themeVariant?: MemexThemeVariant
    theme?: MemexTheme
}
class Root extends React.Component<RootProps, RootState> {
    state: RootState = {}

    async componentDidMount() {
        let themeVariant: MemexThemeVariant = 'dark'
        try {
            themeVariant = await loadThemeVariant()
        } catch (err) {
            console.error('Could not load theme, falling back to dark mode')
        }
        this.setState({ themeVariant, theme: theme({ variant: themeVariant }) })

        chrome.storage.onChanged.addListener(this.handleThemeChange)
    }

    componentWillUnmount() {
        chrome.storage.onChanged.removeListener(this.handleThemeChange)
    }

    private handleThemeChange = async (changes, areaName) => {
            if (areaName !== 'local') {
                return
            }

            if (changes.themeVariant) {
                const { themeVariant } =
                    await chrome.storage.local.get('themeVariant')

                this.setState({
                    themeVariant,
                    theme: theme({ variant: themeVariant }),
                })
            }
    }

    render() {
        if (!this.state.theme) {
            return null
        }

        const { props } = this

        return (
            <StyleSheetManager enableVendorPrefixes target={props.mount.shadowRoot as any}>
                <ThemeProvider theme={this.state.theme}>
                    <AnnotationsSidebarInPage
                        {...props.dependencies}
                        theme={this.state.theme}
                    />
                </ThemeProvider>
            </StyleSheetManager>
        )
    }
}

export function setupInPageSidebarUI(
    mount: InPageUIRootMount,
    dependencies: Omit<
        AnnotationsSidebarDependencies,
        'sidebarContext' | 'theme'
    >,
) {
    if (!mount.root) {
        mount.root = ReactDOM.createRoot(mount.rootElement)
    }
    mount.root.render(
        <StyleSheetManager enableVendorPrefixes target={mount.shadowRoot as any}>
            <Root mount={mount} dependencies={dependencies} />
        </StyleSheetManager>,
    )
}
