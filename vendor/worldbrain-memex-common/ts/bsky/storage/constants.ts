import type { User } from '../../web-interface/types/users'
import { FIREBASE_BSKY_PROVIDER_ID } from '../constants'

export const BSKY_LIST_OWNER_USER: User = {
    id: 'memex-bluesky-bot-id',
    displayName: 'Memex Bluesky Bot',
    platform: FIREBASE_BSKY_PROVIDER_ID,
}
