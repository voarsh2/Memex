import type { Record } from '@atproto/api/dist/client/types/app/bsky/feed/post'
import type { Link } from '@atproto/api/dist/client/types/app/bsky/richtext/facet'

export function postHasLink(postRecord: Record): boolean {
    if (!postRecord.facets) {
        return false
    }

    return postRecord.facets.some((facet) =>
        facet.features.some(
            (feature) => feature.$type === 'app.bsky.richtext.facet#link',
        ),
    )
}

export interface PostUriParts {
    authorDid: string
    recordKey: string
    collection: 'app.bsky.feed.post'
}

/**
 * A post URI has the following format:
 * at://<authorDid>/app.bsky.feed.post/<recordKey>
 */
export function extractPostUriParts(postUri: string): PostUriParts {
    let parts = postUri.match(
        /^at:\/\/([^/]+)\/app\.bsky\.feed\.post\/([^/]+)$/,
    )
    if (!parts || parts.length !== 3) {
        throw new Error('Invalid post URI')
    }
    return {
        authorDid: parts[1],
        collection: 'app.bsky.feed.post',
        recordKey: parts[2],
    }
}

export function createPostUri(parts: PostUriParts): string {
    return `at://${parts.authorDid}/app.bsky.feed.post/${parts.recordKey}`
}

export function extractLinksFromPostFacets(postRecord: Record): string[] {
    if (!postRecord.facets) {
        return []
    }
    return postRecord.facets
        .flatMap((facet) =>
            facet.features?.map((feature) =>
                feature.$type === 'app.bsky.richtext.facet#link'
                    ? (feature as Link).uri
                    : null,
            ),
        )
        .filter((link) => link !== null)
}
