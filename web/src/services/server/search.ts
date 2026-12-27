import type {
    SharedListEntrySearchRequest,
    SharedListEntrySearchResponse,
} from '@worldbrain/memex-common/ts/content-sharing/search'
import type { AuthService } from '../auth/types'
import type { ServerLibrary } from './library'

/** Searches the user's own records, in place of Memex's search service */
export class ServerSearchService {
    constructor(
        private library: ServerLibrary,
        private auth: Pick<AuthService, 'getCurrentUserReference'>,
    ) {}

    async searchListEntries(
        request: SharedListEntrySearchRequest,
    ): Promise<SharedListEntrySearchResponse> {
        const [spaceId] = request.sharedListIds
        const found = await this.library.search(spaceId, {
            query: request.query,
            from: request.fromTimestamp,
            to: request.toTimestamp,
            contentType: request.contentType,
        })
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
