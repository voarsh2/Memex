export interface AnalyticsEvent {
    eventName: string
    createdWhen: number
    userId: string
    str1?: string
    str2?: string
    str3?: string
    int1?: number
    int2?: number
    int3?: number
    time1?: number
    time2?: number
    time3?: number
    float1?: number
    float2?: number
    float3?: number
}

export type ClientAnalyticsEvent = Omit<
    AnalyticsEvent,
    'createdWhen' | 'userId'
>

export interface AnalyticsCoreInterface {
    trackBqEvent(event: ClientAnalyticsEvent): Promise<void>
}
