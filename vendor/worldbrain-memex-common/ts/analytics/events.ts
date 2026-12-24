import { AnalyticsCoreInterface, ClientAnalyticsEvent } from './types'

/// ACCOUNT AND PAYMENTS

export async function trackHitPaywall(
    analytics: AnalyticsCoreInterface,
    event: { type: 'pagesLimit' | 'aiLimit' },
) {
    return analytics.trackBqEvent({
        eventName: 'trackHitPaywall',
        str1: event.type,
    })
}
export async function trackOnboardingPath(
    analytics: AnalyticsCoreInterface,
    event: {
        type: 'Bookmarking' | 'AI' | 'Sharing' | 'PKMsync'
    },
) {
    return analytics.trackBqEvent({
        eventName: 'onboardingSelection',
        str1: event.type,
    })
}
export async function trackInstall(analytics: AnalyticsCoreInterface) {
    return analytics.trackBqEvent({
        eventName: 'trackInstall',
    })
}
export async function trackOnboardingSelection(
    analytics: AnalyticsCoreInterface,
    event: {
        type: 'Bookmarking' | 'AI' | 'Sharing' | 'PKMsync'
    },
) {
    return analytics.trackBqEvent({
        eventName: 'onboardingSelection',
        str1: event.type,
    })
}

/// SHARING & COLLABORATION EVENTS

export async function trackPageLinkCreate(
    analytics: AnalyticsCoreInterface,
    event: { source: 'all' | 'extension' | 'web' },
) {
    return analytics.trackBqEvent({
        eventName: 'trackPageLinkCreate',
        str1: event.source,
    })
}

export async function trackCopyInviteLink(
    analytics: AnalyticsCoreInterface,
    event: {
        inviteType: 'reader' | 'contributer'
        source: 'all' | 'extension' | 'web'
        linkType: 'page-link' | 'space-link'
    },
) {
    return analytics.trackBqEvent({
        eventName: 'trackCopyInviteLink',
        str1: event.inviteType,
        str2: event.linkType,
        str3: event.source,
    })
}

export async function trackAddPageToSharedSpace(
    analytics: AnalyticsCoreInterface,
) {
    return analytics.trackBqEvent({
        eventName: 'trackAddPageToSharedSpace',
    })
}

export async function trackSharedAnnotation(
    analytics: AnalyticsCoreInterface,
    event: { type: 'single' | 'shared' | 'autoShared' | 'bulk' },
) {
    return analytics.trackBqEvent({
        eventName: 'trackSharedAnnotation',
        str1: event.type,
    })
}
export async function trackUnSharedAnnotation(
    analytics: AnalyticsCoreInterface,
    event: { type: 'single' | 'shared' | 'autoShared' | 'bulk' },
) {
    return analytics.trackBqEvent({
        eventName: 'trackUnSharedAnnotation',
        str1: event.type,
    })
}

export async function trackPageActivityIndicatorHit(
    analytics: AnalyticsCoreInterface,
) {
    return analytics.trackBqEvent({
        eventName: 'trackUnSharedAnnotation',
    })
}

/// PERSONAL ORGANISATION EVENTS

export async function trackAnnotationCreate(
    analytics: AnalyticsCoreInterface,
    event: { annotationType: 'highlight' | 'note' | 'annotation' },
) {
    return analytics.trackBqEvent({
        eventName: 'createAnnotation',
        str1: event.annotationType,
    })
}
export async function trackBookmarkCreate(analytics: AnalyticsCoreInterface) {
    return analytics.trackBqEvent({
        eventName: 'createBookmark',
    })
}
export async function trackSpaceCreate(
    analytics: AnalyticsCoreInterface,
    events: { type: 'private' | 'shared' },
) {
    return analytics.trackBqEvent({
        eventName: 'trackSpaceCreate',
        str1: events.type,
    })
}
export async function trackSpaceEntryCreate(
    analytics: AnalyticsCoreInterface,
    event: { type: 'private' | 'shared' },
) {
    return analytics.trackBqEvent({
        eventName: 'trackSpaceEntryCreate',
        str1: event.type,
    })
}
export async function trackQueryAI(analytics: AnalyticsCoreInterface) {
    return analytics.trackBqEvent({
        eventName: 'trackQueryAI',
    })
}
export async function trackSearchExecution(analytics: AnalyticsCoreInterface) {
    return analytics.trackBqEvent({
        eventName: 'trackSearchExecution',
    })
}
