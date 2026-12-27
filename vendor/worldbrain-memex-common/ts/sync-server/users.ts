/**
 * Names and public profiles kept on one's own Supabase, behind the storage
 * interface which the account and profile screens already use
 */
import type UserStorage from '../user-management/storage'
import type { SupabaseClient } from './client'

type Methods = Pick<
    UserStorage,
    | 'getUser'
    | 'ensureUser'
    | 'updateUser'
    | 'getUserPublicProfile'
    | 'createOrUpdateUserPublicProfile'
    | 'getUsersPublicDetails'
>

interface Profile {
    displayName: string | null
    public: any
}

export interface ProfileAccess {
    client: SupabaseClient
    /** Absent when signed out: profiles can still be read */
    token?: string
}

/** To put in place of those which keep profiles in the browser */
export function serverUserMethods(
    access: () => Promise<ProfileAccess | null>,
): Methods {
    const load = async (userId: string | number) => {
        const server = await access()
        return (
            server &&
            server.client.call<Profile | null>(
                'get_profile',
                { p_user: `${userId}` },
                server.token,
            )
        )
    }
    const save = async (displayName: string | null, profile: object | null) => {
        const server = await access()
        if (!server?.token) {
            throw new Error('Not signed in')
        }
        await server.client.call(
            'set_profile',
            { p_display_name: displayName, p_public: profile },
            server.token,
        )
    }
    return {
        getUser: async (userReference) => {
            const found = await load(userReference.id)
            return found
                ? {
                      id: `${userReference.id}`,
                      displayName: found.displayName ?? undefined,
                  }
                : null
        },
        // Kept only once the user chooses it: see the migration
        ensureUser: async (user, userReference) => {
            const found = await load(userReference.id)
            return {
                ...user,
                id: `${userReference.id}`,
                displayName: found?.displayName ?? user.displayName,
            }
        },
        updateUser: async (_userReference, _options, updates) => {
            if (updates.displayName != null) {
                await save(updates.displayName, null)
            }
        },
        getUsersPublicDetails: async (userReferences) => {
            const result: any = {}
            await Promise.all(
                userReferences.map(async ({ id }) => {
                    const found = await load(id)
                    if (found) {
                        result[id] = {
                            user: {
                                displayName: found.displayName ?? undefined,
                            },
                            profile: found.public ?? undefined,
                        }
                    }
                }),
            )
            return result
        },
        getUserPublicProfile: async (userReference) =>
            (await load(userReference.id))?.public ?? null,
        createOrUpdateUserPublicProfile: async (
            _userReference,
            _options,
            updates,
        ) => {
            await save(null, updates)
        },
    }
}
