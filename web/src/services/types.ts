import type { ServerLibrary } from './server/library'
import type { Services as SharedServices } from '@worldbrain/memex-common/ts/services/types'
import type { YoutubeService } from '@worldbrain/memex-common/ts/services/youtube'
import type { AuthService } from './auth/types'
import type FixtureService from './fixtures'
import type RouterService from './router'
import type { ScenarioService } from './scenarios'
import type { DocumentTitleService } from './document-title'
import type { ActivityStreamsService } from '@worldbrain/memex-common/ts/activity-streams/types'
import type { UserMessageService } from '@worldbrain/memex-common/ts/user-messages/service/types'
import type UserManagementService from '../features/user-management/service'
import type { LocalStorageService } from './local-storage/types'
import type { MemexExtensionService } from './memex-extension'
import type { AnalyticsService } from './analytics'
import type { SummarizationService } from '@worldbrain/memex-common/ts/summarization'
import type { FullTextSearchService } from './full-text-search'
import type { PublicApiServiceInterface } from '@worldbrain/memex-common/ts/public-api/types'
import type { PdfUploadServiceInterface } from '@worldbrain/memex-common/ts/pdf/uploads/types'
import type { BlueskyServiceInterface } from '@worldbrain/memex-common/ts/bsky/service/types'
import type { ConsumptionProgressService } from '../features/consumption-progress/service'

type UIServices = 'logicRegistry' | 'device'
export type UIElementServices<Wanted extends keyof Services = never> = Pick<
    Services,
    UIServices | Wanted
>

export type Services = SharedServices & {
    router: RouterService
    auth: AuthService
    /** Present when the app shows a server's data */
    library?: ServerLibrary
    bluesky: BlueskyServiceInterface
    fixtures: FixtureService
    scenarios: ScenarioService
    documentTitle: DocumentTitleService
    localStorage: LocalStorageService
    userMessages: UserMessageService
    youtube: YoutubeService
    memexExtension: MemexExtensionService
    analytics: AnalyticsService
    fullTextSearch: FullTextSearchService

    // Feature specific services
    activityStreams: ActivityStreamsService
    userManagement: UserManagementService
    summarization: SummarizationService
    publicApi: PublicApiServiceInterface
    pdfUploadService: PdfUploadServiceInterface
    consumptionProgress: ConsumptionProgressService
}
