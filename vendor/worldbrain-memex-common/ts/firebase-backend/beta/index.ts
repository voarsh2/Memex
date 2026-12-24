import type * as admin from 'firebase-admin'
import type { FunctionsConfigGetter, RequiredFunctionV2Modules } from '../types'
const Airtable = require('airtable')

export const registerBetaUserCall = (
    firebase: typeof admin,
    functions: RequiredFunctionV2Modules,
    getConfig: FunctionsConfigGetter,
) =>
    functions.https.onCall(async (request) => {
        const { airtable: config } = getConfig()
        const { api_key: apiKey, customers_base: customersBaseId } = config
        if (typeof apiKey !== 'string') {
            throw new Error(`airtable.api_key incorrectly configured`)
        }
        if (typeof customersBaseId !== 'string') {
            throw new Error(`airtable.customers_base incorrectly configured`)
        }
        const uid = request.auth?.uid
        if (!uid) {
            throw new Error(
                `cannot register beta user without being authenticated`,
            )
        }
        const user = await firebase.auth().getUser(uid)
        if (!user) {
            throw new Error('could not find user to register')
        }
        const email = user.email
        if (!email) {
            throw new Error(
                'could not find e-mail address for authenticated user',
            )
        }

        const airtable = new Airtable({ apiKey })
        const base = airtable.base(customersBaseId)
        const table = base('tblpc3TEyyDzIHNVa')

        await table.create([
            {
                fields: {
                    Email: email,
                },
            },
        ])
    })
