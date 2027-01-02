import type { ContentScriptComponent } from '../types'
import type { RemoteFunction } from 'src/util/webextensionRPC'
import type { UnifiedAnnotation } from 'src/annotations/cache/types'

export interface ContentScriptsInterface<Role extends 'provider' | 'caller'> {
    injectContentScriptComponent: RemoteFunction<
        Role,
        { component: ContentScriptComponent }
    >
    reloadTab: RemoteFunction<Role, chrome.tabs.ReloadProperties>
    /** Said by a content script once its functions are registered */
    contentScriptReady: RemoteFunction<Role, void>
    getCurrentTab: RemoteFunction<Role, void, { id: number; url: string }>
    openBetaFeatureSettings: RemoteFunction<
        Role,
        {
            email: string
            userId: string
        },
        {
            status: 'granted' | 'requested'
        }
    >
    openAuthSettings: RemoteFunction<Role, void>
    openPdfInViewer: RemoteFunction<
        Role,
        {
            fullPageUrl: string
        }
    >
    openPageWithSidebarInSelectedListMode: RemoteFunction<
        Role,
        {
            fullPageUrl: string
            sharedListId: string
            manuallyPullLocalListData?: boolean
        }
    >
    /** Opens a saved page or PDF, and goes to where reading got to */
    openPageAtReadingPosition: RemoteFunction<
        Role,
        {
            fullPageUrl: string
            isPdf?: boolean
        },
        void
    >
    goToAnnotationFromDashboardSidebar: RemoteFunction<
        Role,
        {
            fullPageUrl: string
            annotationCacheId: UnifiedAnnotation['unifiedId']
        },
        void
    >
}
