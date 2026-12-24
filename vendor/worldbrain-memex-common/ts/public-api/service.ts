import * as argon2 from 'argon2'
import { FunctionsBackendStorage } from '../firebase-backend/types'
import { PersonalApiKey, PublicApiServiceInterface } from './types'

export class PublicApiService implements PublicApiServiceInterface {
    constructor(
        public options: {
            storageModules: Pick<
                FunctionsBackendStorage['modules'],
                'publicApi'
            >
            generateKey(): string
            getCurrentUserId(): Promise<number | string | null>
        },
    ) {}

    createPersonalKey: PublicApiServiceInterface['createPersonalKey'] = async (
        params,
    ) => {
        const user = await this.options.getCurrentUserId()
        if (!user) {
            return { error: 'not-authenticated' }
        }

        const secretPlain = this.options.generateKey()
        const secretHash = await argon2.hash(secretPlain)
        const key: Omit<PersonalApiKey, 'id'> = {
            user,
            createdWhen: this._getNow(),
            secretHash,
            label: params.label,
        }
        const {
            object,
        } = await this.options.storageModules.publicApi.createPersonalKey(key)
        return { error: null, secretPlain, id: object.id }
    }

    getPersonalKeys: PublicApiServiceInterface['getPersonalKeys'] = async (
        params,
    ) => {
        const user = await this.options.getCurrentUserId()
        if (!user) {
            return { error: 'not-authenticated' }
        }
        return {
            error: null,
            keys: await this.options.storageModules.publicApi.getPersonalKeys({
                type: 'user-reference',
                id: user,
            }),
        }
    }

    deletePersonalKey: PublicApiServiceInterface['deletePersonalKey'] = async (
        params,
    ) => {
        const user = await this.options.getCurrentUserId()
        if (!user) {
            return { error: 'not-authenticated' }
        }
        await this.options.storageModules.publicApi.deletePersonalKey(
            {
                type: 'user-reference',
                id: user,
            },
            {
                type: 'personal-api-key-reference',
                id: params.id,
            },
        )
        return { error: null }
    }

    _getNow = () => Date.now()
}
