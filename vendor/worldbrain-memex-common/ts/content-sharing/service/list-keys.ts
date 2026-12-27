import type { ListKeysServiceInterface } from './types'
import type ContentSharingStorage from '../storage'
import { SharedListReference, SharedListRoleID } from '../types'

export interface Dependencies {
    serverStorage: ContentSharingStorage
}

export default abstract class ListKeysService
    implements ListKeysServiceInterface {
    constructor(private deps: Dependencies) {}

    private getKeyStringFromLink(params: { link: string }): string {
        const matchRes = params.link.match(/\?key=([\w-]+)/)

        if (matchRes == null || matchRes.length < 2) {
            throw new Error('Could not find key string in link')
        }

        return matchRes[1]
    }

    getExistingKeyLinksForList: ListKeysServiceInterface['getExistingKeyLinksForList'] = async (
        params,
    ) => {
        const readerLink = {
            link: this.getKeyLink({ listReference: params.listReference }),
            roleID: SharedListRoleID.Commenter,
        }

        const sharedListKeys = await this.deps.serverStorage.getListKeys({
            listReference: params.listReference,
        })

        const foundLinks = sharedListKeys.map((key) => {
            const keyString = key.reference.id.toString()
            return {
                keyString,
                roleID: key.roleID,
                link: this.getKeyLink({
                    listReference: params.listReference,
                    keyString,
                }),
            }
        })

        // A reader link with a key in it takes the place of the bare one
        return {
            links: foundLinks.some(
                (link) => link.roleID === SharedListRoleID.Commenter,
            )
                ? foundLinks
                : [readerLink, ...foundLinks],
        }
    }

    generateKeyLink: ListKeysServiceInterface['generateKeyLink'] = async (
        params,
    ) => {
        let keyString: string | undefined

        if (params.key.roleID !== SharedListRoleID.Commenter) {
            const createListResult = await this.deps.serverStorage.createListKey(
                params,
            )
            keyString = createListResult.keyString
        }

        return {
            keyString,
            roleID: params.key.roleID,
            link: this.getKeyLink({
                listReference: params.listReference,
                keyString,
            }),
        }
    }

    deleteKeyLink: ListKeysServiceInterface['deleteKeyLink'] = async (
        params,
    ) => {
        await this.deps.serverStorage.deleteListKey({
            listReference: params.listReference,
            keyString: this.getKeyStringFromLink(params),
        })
    }

    protected abstract getKeyLink(params: {
        listReference: SharedListReference
        keyString?: string
    }): string

    abstract hasCurrentKey: ListKeysServiceInterface['hasCurrentKey']
    abstract getCurrentKey: ListKeysServiceInterface['getCurrentKey']
    abstract processCurrentKey: ListKeysServiceInterface['processCurrentKey']
}
