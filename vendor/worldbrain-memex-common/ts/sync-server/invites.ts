/**
 * Invite links, kept on one's own Supabase: the keys in the links a list's
 * owner gives out, and joining a list with one
 */
import type ContentSharingStorage from '../content-sharing/storage'
import { SharedListRoleID } from '../content-sharing/types'
import type { SupabaseAuthService } from './auth'

type Auth = Pick<SupabaseAuthService, 'getAccess'>

const call = async <T>(auth: Auth, name: string, args: object): Promise<T> => {
    const access = await auth.getAccess()
    if (!access) {
        throw new Error('Not signed in')
    }
    return access.client.call(name, args, access.token)
}

/** False if the key is not, or is no longer, a good one */
export const acceptListKey = (
    auth: Auth,
    listId: string,
    keyString: string,
): Promise<boolean> =>
    call(auth, 'accept_list_key', { p_list: listId, p_key: keyString })

type ListKeyMethods = Pick<
    ContentSharingStorage,
    'getListKeys' | 'createListKey' | 'deleteListKey'
>

export function serverListKeyMethods(auth: Auth): ListKeyMethods {
    return {
        getListKeys: async ({ listReference }) => {
            const keys = await call<
                Array<{ key: string; role: SharedListRoleID }>
            >(auth, 'get_list_keys', { p_list: `${listReference.id}` })
            return keys.map(({ key, role }) => ({
                reference: {
                    type: 'shared-list-key-reference' as const,
                    id: key,
                },
                id: key,
                roleID: role,
            })) as any
        },
        createListKey: async ({ key, listReference, listKeyReference }) => ({
            keyString: await call<string>(auth, 'create_list_key', {
                p_list: `${listReference.id}`,
                p_role: key.roleID,
                p_key: listKeyReference ? `${listKeyReference.id}` : null,
            }),
        }),
        deleteListKey: async ({ listReference, keyString }) => {
            await call(auth, 'delete_list_key', {
                p_list: `${listReference.id}`,
                p_key: keyString,
            })
        },
    }
}
