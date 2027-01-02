import StorageManager from '@worldbrain/storex/ts'
import { normalizeUrl } from '@worldbrain/memex-common/ts/url-utils/normalize'
import ConsumptionProgressStorage from './storage'
import type { ConsumptionProgressInterface } from '../types'

export class ConsumptionProgressBackground {
    storage: ConsumptionProgressStorage
    remoteFunctions: ConsumptionProgressInterface<'provider'>
    removeForPage: (pageUrl: string) => Promise<void>

    constructor(options: {
        storageManager: StorageManager
        onChange: (resourceKey: string) => Promise<void>
        getDeviceId?: () => Promise<string | null>
    }) {
        this.storage = new ConsumptionProgressStorage(options)
        this.removeForPage = async (pageUrl) => {
            for (const key of await this.storage.removeForPage(pageUrl)) {
                await options.onChange(key)
            }
        }
        const announcing =
            <P extends { resourceKey: string }>(
                write: (params: P) => Promise<void>,
            ) =>
            async (params: P) => {
                await write(params)
                await options.onChange(params.resourceKey)
            }
        this.remoteFunctions = {
            getVideoConsumptionProgress: this.storage.getVideo,
            setVideoConsumptionProgress: announcing(this.storage.setVideo),
            deleteConsumptionProgress: announcing(this.storage.delete),
            getReadingConsumptionProgress: ({ resourceKey }) => this.storage.getReading(resourceKey),
            setReadingConsumptionProgress: announcing(this.storage.saveReading),
            deleteReadingConsumptionProgress: announcing(this.storage.deleteReading),
            listConsumptionProgress: this.storage.list,
            listConsumptionSessions: this.storage.listSessions,
            restartConsumptionProgress: announcing(this.storage.restart),
            isPageKept: async ({ url }) =>
                !!(await options.storageManager
                    .collection('pages')
                    .findOneObject({ url: normalizeUrl(url) })),
        }
    }

}

