export interface NormalizationRule {
    /** A list of query params to address as part of the defined rule. */
    rules: string[]
    /** Denotes whether to `keep` or `remove` those query params defined in `rules`. */
    type: 'keep' | 'remove'
}

export interface NormalizationOptions {
    skipQueryRules?: boolean
    skipProtocolTrim?: boolean
    suppressParseError?: boolean
    normalizeProtocol?: boolean
    stripHash?: boolean
    stripWWW?: boolean
    removeTrailingSlash?: boolean
    removeQueryParameters?: RegExp[]
    removeDirectoryIndex?: RegExp[]
}

export type URLNormalizer = (
    url: string,
    customOpts?: NormalizationOptions,
) => string
