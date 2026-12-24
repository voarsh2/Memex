import type { AuthService } from '../../authentication/types'
import type { ActivityStreamsService } from '../types'
import type { ActivityStreamsStorage } from '../storage/types'

export interface ActivityIndicatorServiceInterface {
    checkActivityStatus: () => Promise<ActivityStatus>
    markActivitiesAsSeen: (timestamp?: number) => Promise<void>
}

export type ActivityStatus =
    | 'not-logged-in'
    | 'has-unseen'
    | 'all-seen'
    | 'error'

export interface Dependencies {
    authService: AuthService
    activityStreamsService: ActivityStreamsService
    activityStreamsStorage: ActivityStreamsStorage
    setStatusCacheFlag: (hasActivity: boolean) => Promise<void>
    getStatusCacheFlag: () => Promise<boolean>
    captureError?: (error: Error) => void
}

export default class ActivityIndicatorService
    implements ActivityIndicatorServiceInterface {
    constructor(private deps: Dependencies) {}

    private async retreiveServerStatus(
        userId: string,
    ): Promise<ActivityStatus> {
        try {
            const [serviceResult, storageResult] = await Promise.all([
                this.deps.activityStreamsService.getHomeFeedInfo(),
                this.deps.activityStreamsStorage.retrieveHomeFeedTimestamp({
                    user: { type: 'user-reference', id: userId },
                }),
            ])

            if (!serviceResult?.latestActivityTimestamp) {
                return 'all-seen'
            }

            if (!storageResult?.timestamp) {
                return 'has-unseen'
            }

            return serviceResult.latestActivityTimestamp >
                storageResult.timestamp
                ? 'has-unseen'
                : 'all-seen'
        } catch (err) {
            this.deps.captureError?.(err)
            return 'error'
        }
    }

    checkActivityStatus: ActivityIndicatorServiceInterface['checkActivityStatus'] = async () => {
        const user = await this.deps.authService.getCurrentUser()
        if (!user) {
            await this.deps.setStatusCacheFlag(false)
            return 'not-logged-in'
        }

        const hasCachedActivity = await this.deps.getStatusCacheFlag()
        if (hasCachedActivity === true) {
            return 'has-unseen'
        }

        const status = await this.retreiveServerStatus(user.id)
        const hasUnseen = status === 'has-unseen'
        if (hasCachedActivity !== hasUnseen) {
            await this.deps.setStatusCacheFlag(hasUnseen)
        }
        return status
    }

    markActivitiesAsSeen: ActivityIndicatorServiceInterface['markActivitiesAsSeen'] = async (
        timestamp = Date.now(),
    ) => {
        const user = await this.deps.authService.getCurrentUser()
        if (!user) {
            return
        }

        await this.deps.setStatusCacheFlag(false)

        // timeout for 30 seconds so that the feed does not update its timestamp before the feed is displayed and create a situation where items show up as "seen" even if they are new

        const StartTimeStampToStore = Date.now()

        setTimeout(async () => {
            await this.deps.activityStreamsStorage.updateHomeFeedTimestamp({
                user: { type: 'user-reference', id: user.id },
                timestamp: StartTimeStampToStore,
            })
        }, 30000)
    }
}
