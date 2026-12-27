import { load as parseYaml } from 'js-yaml'
// import * as jsYaml from 'js-yaml'
import { loadFixtures } from '@worldbrain/storex-data-tools/lib/test-fixtures/loading'
// import { dumpFixtures } from '@worldbrain/storex-data-tools/lib/test-fixtures/dumping'
import { Storage } from '../../storage/types'
import { FixtureFetcher, Fixture } from './types'
import { GenerateTestDataOptions, generateTestData } from './generation'
import { loadFixture } from './utils'
export * from './types'

export default class FixtureService {
    private loading = Promise.resolve()

    constructor(
        private options: { storage: Storage; fixtureFetcher: FixtureFetcher },
    ) {}

    async generateAndLoadFixture(options: GenerateTestDataOptions) {
        const testData = generateTestData(
            this.options.storage.serverStorageManager.registry,
            options,
        )
        for (const [collectionName, objects] of Object.entries(testData)) {
            for (const object of objects) {
                await this.options.storage.serverStorageManager.operation(
                    'createObject',
                    collectionName,
                    object,
                )
            }
        }
    }

    async loadFixture(
        name: string,
        options?: { context?: { [key: string]: any } },
    ) {
        return (this.loading = (async () => {
            let fixture = await this.options.fixtureFetcher(name)
            await loadFixtures({
                storageManager: this.options.storage.serverStorageManager,
                fixtures: fixture.objects,
                context: options && options.context,
            })
        })())
    }

    // async dumpFixtures(options : { collections : string[] }) {
    //     return jsYaml.safeDump(await dumpFixtures(this.options.storage.manager, options))
    // }

    async waitForFixtureLoad() {
        return this.loading
    }
}

const fixtureFiles = import.meta.glob('../../../fixtures/*.yaml', {
    query: '?raw',
    import: 'default',
}) as { [path: string]: () => Promise<string> }

/** Example data for the in-browser storage, from web/fixtures/ */
export async function defaultFixtureFetcher(name: string): Promise<Fixture> {
    return loadFixture(name, {
        fixtureFetcher: async (single) => {
            const file = fixtureFiles[`../../../fixtures/${single}.yaml`]
            if (!file) {
                throw new Error(`No fixture called ${single}`)
            }
            return parseYaml(await file()) as Fixture
        },
    })
}
