import * as argon2 from 'argon2'
import { UserReference } from '../web-interface/types/users'
import { AutoPk } from '../storage/types'
import { PublicApiStorage } from './storage'

export async function authenticatePersonalApiKey(params: {
    apiStorage: Pick<PublicApiStorage, 'getPersonalKey'>
    providedKey: { id: AutoPk; secretPlain: string }
}): Promise<UserReference | null> {
    const actualKey = await params.apiStorage.getPersonalKey({
        type: 'personal-api-key-reference',
        id: params.providedKey.id,
    })
    if (!actualKey) {
        return null
    }
    const match = await argon2.verify(
        actualKey.secretHash,
        params.providedKey.secretPlain,
    )
    return match ? { type: 'user-reference', id: actualKey.user } : null
}
