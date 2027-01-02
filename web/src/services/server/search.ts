import type {
    SharedListEntrySearchRequest,
    SharedListEntrySearchResponse,
} from '@worldbrain/memex-common/ts/content-sharing/search'
import type { AuthService } from '../auth/types'
import type { ServerLibrary } from './library'
import { createConsumptionFilter } from '@worldbrain/memex-common/ts/consumption-progress/filter'
import type { AnyConsumptionProgress } from '@worldbrain/memex-common/ts/consumption-progress/types'

/** Searches the user's own records, in place of Memex's search service */
export class ServerSearchService {
    constructor(
        private library: ServerLibrary,
        private auth: Pick<AuthService, 'getCurrentUserReference'>,
        private listProgress: () => Promise<AnyConsumptionProgress[]>,
    ) {}

    async searchListEntries(
        request: SharedListEntrySearchRequest,
    ): Promise<SharedListEntrySearchResponse> {
        const [spaceId] = request.sharedListIds
        // A route can identify a Space by its remote shared-list ID even
        // though the server's indexed records use the owner's local Space ID.
        const searchSpaceId =
            (await this.library.spaceForSharedList(spaceId)) ?? spaceId
        let found = await this.library.search(searchSpaceId, {
            query: request.query,
            from: request.fromTimestamp,
            to: request.toTimestamp,
            contentType: request.contentType,
        })
        if (request.consumptionFilter) {
            const matches = createConsumptionFilter(request.consumptionFilter, await this.listProgress())
            found = found.filter(entry => matches(entry.originalUrl))
        }
        const size = request.pageSize!
        const start = ((request.page ?? 1) - 1) * size
        const shown = await this.library.titled(
            found.slice(start, start + size),
        )
        const creator = `${this.auth.getCurrentUserReference()!.id}`
        return {
            sharedListEntries: shown.map((entry) => ({
                id: entry.id,
                creator: entry.creator ?? creator,
                sharedList: spaceId,
                normalizedUrl: entry.normalizedUrl,
                originalUrl: entry.originalUrl,
                entryTitle: entry.title!,
                createdWhen: entry.when,
                updatedWhen: entry.when,
            })),
        }
    }
}
