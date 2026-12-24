import { UserReference } from '../web-interface/types/users'

export const getUserReference = (userId: string | number): UserReference => {
    return { type: 'user-reference', id: userId }
}
