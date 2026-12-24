import * as functions from 'firebase-functions/v1'
import { CallableContext } from 'firebase-functions/v1/https'
const createTwilioClient = require('twilio')

export const generateTwilioNTSToken = functions.https.onCall(
    async (data: any, _context: CallableContext) => {
        const accountSid =
            (functions.config().twilio || {}).sid || data.twilioSid
        const authToken =
            (functions.config().twilio || {}).token || data.twilioToken
        const client = createTwilioClient(accountSid, authToken)
        const token = await client.tokens.create()
        return { iceServers: token.iceServers }
    },
)
