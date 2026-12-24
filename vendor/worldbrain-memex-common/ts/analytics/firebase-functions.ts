import type * as adminModule from 'firebase-admin'
import type * as functionsV1Module from 'firebase-functions/v1'
import { BigQuery } from '@google-cloud/bigquery'
import { CallableContext } from 'firebase-functions/v1/https'
import { createStorage } from '../firebase-backend/setup'

export function analyticsFunctions(
    admin: typeof adminModule,
    functions: typeof functionsV1Module,
) {
    const trackInstall = functions.https.onCall(async (data, _context) => {
        if (!_context.auth) {
            return
        }
        const storage = await createStorage({ firebase: admin as any })
        await storage.modules.analytics.trackInstall({
            user: { type: 'user-reference', id: _context.auth?.uid },
            time: Date.now(),
        })
    })
    const trackUninstall = functions.https.onRequest(async (req, res) => {
        const userId = req.query.userId as number | string
        const storage = await createStorage({ firebase: admin as any })
        await storage.modules.analytics.trackUninstall({
            user: { type: 'user-reference', id: userId },
            time: Date.now(),
        })
        res.redirect('https://airtable.com/shrZ987GUsOWWMH7L')
    })
    const trackRegistered = functions.auth.user().onCreate(async (user) => {
        const storage = await createStorage({ firebase: admin as any })
        await storage.modules.analytics.trackRegistered({
            user: { type: 'user-reference', id: user.uid },
            time: Date.now(),
        })
    })
    const trackEvent = functions.https.onCall(
        async (data: any, _context: CallableContext) => {
            const { uid } = _context.auth ?? {}
            if (!uid) {
                return
            }
            const bigquery = new BigQuery()
            try {
                await bigquery
                    .dataset('analytics')
                    .table('generic_analytics')
                    .insert([
                        {
                            createdWhen: bigquery.timestamp(Date.now() / 1000),
                            userId: uid,
                            eventName: data.eventName,
                            str1: data.str1 ?? null,
                            str2: data.str2 ?? null,
                            str3: data.str3 ?? null,
                            int1: data.int1 ?? null,
                            int2: data.int2 ?? null,
                            int3: data.int3 ?? null,
                            time1: data.time1
                                ? bigquery.timestamp(data.time1 / 1000)
                                : null,
                            time2: data.time2
                                ? bigquery.timestamp(data.time2 / 1000)
                                : null,
                            time3: data.time3
                                ? bigquery.timestamp(data.time3 / 1000)
                                : null,
                            float1: data.float1 ?? null,
                            float2: data.float2 ?? null,
                            float3: data.float3 ?? null,
                        },
                    ])
            } catch (err) {
                if ('errors' in err) {
                    for (const item of err.errors) {
                        console.error(item)
                    }
                }
            }
        },
    )

    return { trackInstall, trackUninstall, trackRegistered, trackEvent }
}
