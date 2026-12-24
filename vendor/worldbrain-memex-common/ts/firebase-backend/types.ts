import type {
    onCall,
    onRequest,
    CallableRequest,
} from 'firebase-functions/v2/https'
import type { defineSecret, defineString } from 'firebase-functions/params'
import type {
    onDocumentCreated,
    onDocumentDeleted,
} from 'firebase-functions/v2/firestore'
import type StorageManager from '@worldbrain/storex/ts'
import type ContentConversationStorage from '../content-conversations/storage'
import type ContentSharingStorage from '../content-sharing/storage'
import type UserStorage from '../user-management/storage'
import type { ActivityStreamsService } from '../activity-streams/types'
import type { ContentSharingBackend } from '../content-sharing/backend'
import type { UserMessageService } from '../user-messages/service/types'
import type ActivityFollowsStorage from '../activity-follows/storage'
import type ActivityStreamsStorage from '../activity-streams/storage'
import type { PersonalCloudService } from '../personal-cloud/backend/types'
import type PersonalCloudStorage from '../personal-cloud/storage'
import type DiscordStorage from '../discord/storage'
import type PersonalAnalyticsStorage from '../analytics/storage'
import type { AutoPk } from '../storage/types'
import type { PushMessagingServiceInterface } from '../push-messaging/types'
import type { ContentSharingFirebaseConfig } from '../content-sharing/storage/types'
import type { DiscordRetroSyncStorage } from '../discord/queue'
import type SlackStorage from '../slack/storage'
import type { SlackRetroSyncStorage } from '../slack/storage/retro-sync'
import type { PublicApiStorage } from '../public-api/storage'
import type { PublicApiServiceInterface } from '../public-api/types'
import type { UploadsStorage } from '../uploads/storage'
import type { PdfUploadBackend } from '../pdf/uploads/backend'
import type { BlueskyStorage } from '../bsky/storage'
import type { BlueskyServiceInterface } from '../bsky/service/types'

export interface FunctionsBackendStorageModules {
    users: UserStorage
    contentSharing: ContentSharingStorage
    contentConversations: ContentConversationStorage
    activityStreams: ActivityStreamsStorage
    activityFollows: ActivityFollowsStorage
    analytics: PersonalAnalyticsStorage
    personalCloud: PersonalCloudStorage
    slack: SlackStorage
    slackRetroSync: SlackRetroSyncStorage
    discord: DiscordStorage
    discordRetroSync: DiscordRetroSyncStorage
    bluesky: BlueskyStorage
    publicApi: PublicApiStorage
    uploads: UploadsStorage
}
export interface FunctionsBackendStorage {
    manager: StorageManager
    modules: FunctionsBackendStorageModules
}
export interface FunctionsBackendServices {
    activityStreams: ActivityStreamsService
    contentSharing: ContentSharingBackend
    bluesky: BlueskyServiceInterface
    userMessages: UserMessageService
    pushMessaging: PushMessagingServiceInterface
    personalCloud: PersonalCloudService
    publicApi: PublicApiServiceInterface
    pdfUploads: PdfUploadBackend
}

export type ExceptionCapturer = (
    error: Error,
    context?: { user: { id: AutoPk }; extra: { [key: string]: any } },
) => Promise<void>

export type FirebaseCloudFunction<T = any, Return = any | Promise<any>> = (
    req: CallableRequest<T>,
) => Return

/**
 * NOTE: This method cannot be called outside of a cloud function's runtime scope, else deployment will fail.
 */
export type FunctionsConfigGetter = () => FunctionsConfig

export interface FunctionsConfig {
    social_previews?: { web_ui_bundles?: string }
    content_sharing?: Partial<ContentSharingFirebaseConfig>
    deployment?: { environment?: 'staging' | 'production' }
    airtable?: { api_key?: string; customers_base?: string }
    loops?: { api_key?: string }
    featurebase?: { api_key?: string; sso_key?: string }
    getstreams?: { key?: string; secret?: string }
    chargebee?: { site?: string; api_key?: string }
    countly?: { app_key?: string; app_domain?: string }
    twilio?: { sid?: string; token?: string }
    sentry?: { dsn?: string }
}

// TODO: Type this so it accepts an opt. list of req'd modules
//  e.g., RequiredFunctionV2Modules<'https' | 'firestore'>
export interface RequiredFunctionV2Modules {
    https: {
        onCall: typeof onCall
        onRequest: typeof onRequest
    }
    firestore: {
        onDocumentCreated: typeof onDocumentCreated
        onDocumentDeleted: typeof onDocumentDeleted
    }
}

export interface RequiredFunctionParamsModules {
    defineString: typeof defineString
    defineSecret: typeof defineSecret
}
