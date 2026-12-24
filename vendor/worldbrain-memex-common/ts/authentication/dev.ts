import type { AuthenticatedUser } from './types'

export const TEST_USER: AuthenticatedUser = {
    id: 'test@test.com',
    email: 'test@test.com',
    emailVerified: true,
    displayName: 'Test User',
}
