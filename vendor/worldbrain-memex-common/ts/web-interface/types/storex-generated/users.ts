export type User =
    {
        platform?: string
        platformId?: string
        displayName?: string
        id?: string
    }

export type UserEmail =
    {
        address: string
        isPrimary: boolean
        isActive: boolean
    }
