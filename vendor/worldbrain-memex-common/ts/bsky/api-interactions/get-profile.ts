import { BSKY_PROFILE_PATH, BSKY_PUBLIC_API_URL } from '../constants'
import type { BlueskyUser } from '../storage/types'

export async function getProfileData(did: string): Promise<BlueskyUser> {
    const response = await fetch(
        `${BSKY_PUBLIC_API_URL}${BSKY_PROFILE_PATH}?actor=${did}`,
    )

    if (!response.ok) {
        let errorBody = await response.text()
        throw new Error(
            `Failed to fetch profile data: ${response.status} ${errorBody}`,
        )
    }

    return (await response.json()) as BlueskyUser
}
