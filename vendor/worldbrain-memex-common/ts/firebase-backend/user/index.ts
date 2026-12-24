import * as functionsV1Module from 'firebase-functions/v1'
import type { UserRecord } from 'firebase-admin/auth'
const Airtable = require('airtable')
import axios from 'axios'
import type { FunctionsConfigGetter } from '../types'

// @ts-ignore Type resolution for v1 in v7
export const sendWelcomeEmailOnSignUp = functionsV1Module.auth
    .user()
    .onCreate(async (user: UserRecord) => {
        // @ts-ignore config() type in v1 v7
        const config = functionsV1Module.config()
        const apiKey = config.elasticemail.api_key
        const defaultTemplateId = '18692'
        const template =
            config.elasticemail.template ||
            defaultTemplateId

        const axiosInstance = require('axios').default
        var querystring = require('querystring')

        const data = {
            apiKey,
            template,
            to: user.email,
            from: 'oli@worldbrain.io',
        }
        const emailResult = await axiosInstance.post(
            'https://api.elasticemail.com/v2/email/send',
            querystring.stringify(data),
        )
    })

// export const addToAirtableOnSignUp = functions.auth
//     .user()
//     .onCreate(async (user: UserRecord) => {
//         const config = functions.config().airtable
//         const { api_key: apiKey, customers_base: baseId } = config
//         if (typeof apiKey !== 'string') {
//             throw new Error(`airtable.api_key incorrectly configured`)
//         }
//         if (typeof baseId !== 'string') {
//             throw new Error(`airtable.customers_base incorrectly configured`)
//         }
//         const email = user.email
//         if (!email) {
//             throw new Error(
//                 'could not find e-mail address for authenticated user',
//             )
//         }

//         const airtable = new Airtable({ apiKey })
//         const base = airtable.base(baseId)
//         const table = base('tblls2fgEwZVESRPG')

//         await table.create([
//             {
//                 fields: {
//                     Email: email,
//                     UserType: ['Beta User'],
//                     FirebaseID: user.uid,
//                 },
//             },
//         ])
//     })

export function addToLoopsOnSignUp(
    functions: typeof functionsV1Module,
    getConfig: FunctionsConfigGetter,
) {
    return functions.auth.user().onCreate(async (user: UserRecord) => {
        const config = getConfig()

        const isStaging = config.deployment.environment === 'staging'

        if (!isStaging) {
            // loops
            const loopsConfig = config.loops
            const loopsApiKey = loopsConfig.api_key
            const url = 'https://app.loops.so/api/v1/contacts/create'

            const headers = {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${loopsApiKey}`,
            }

            const data = {
                email: user.email,
                userGroup: 'Beta User', // Customize as needed
                source: 'Firebase Auth Signup', // Customize the source as needed
            }

            try {
                const response = await axios.post(url, data, { headers })
            } catch (error: any) {
                console.error('Error adding to Loops:', error.response?.data)
                throw new Error('Failed to add user to Loops')
            }
            // featurebase
            const featurebaseConfig = config.featurebase
            const featurebaseApiKey = featurebaseConfig.api_key
            const urlFeaturebase =
                'https://do.featurebase.app/v2/organization/identifyUser'

            const headersFeaturebase = {
                'Content-Type': 'application/json',
                'X-API-Key': featurebaseApiKey,
            }

            const dataFeaturebase = {
                email: user.email,
                id: user.uid,
                name: 'New Signup',
                subscribedToChangelog: true,
            }

            try {
                const responseFeaturebase = await axios.post(
                    urlFeaturebase,
                    dataFeaturebase,
                    { headers: headersFeaturebase },
                )
            } catch (error: any) {
                console.error(
                    'Error adding to Featurebase:',
                    error.response?.data,
                )
                throw new Error('Failed to add user to Featurebase')
            }
        }
    })
}
