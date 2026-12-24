import fetch from 'node-fetch'
import type { FunctionsConfigGetter, RequiredFunctionV2Modules } from '../types'

const redirectUrl = 'https://airtable.com/shrZ987GUsOWWMH7L'

export function uninstallAnalyticsFunctions(
    functions: RequiredFunctionV2Modules,
    getConfig: FunctionsConfigGetter,
) {
    return {
        uninstall: functions.https.onRequest(
            { cors: true },
            async (req, resp) => {
                let backgroundFunctionUrl = `https://${req.hostname}/uninstallLog?user=${req.query.user}`
                fetch(backgroundFunctionUrl)
                resp.redirect(redirectUrl)
            },
        ),
        uninstallLog: functions.https.onRequest(async (req, resp) => {
            const config = getConfig()
            const appKey = config.countly.app_key
            const appDomain = config.countly.app_domain
            const user = req.query.user
            const events = JSON.stringify({
                key: 'Global::uninstallExtension',
                count: 1,
            })
            const analyticsUrl = `https://${appDomain}/i?app_key=${appKey}&device_id=${user}&events=${events}`
            await fetch(analyticsUrl)
            resp.send('Done')
        }),
    }
}
