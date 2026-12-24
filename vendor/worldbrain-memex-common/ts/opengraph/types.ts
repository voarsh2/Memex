/** See docs for full data shape: https://www.opengraph.io/documentation */
export interface OpenGraphSiteLookupResponse {
    url: string
    hybridGraph: {
        title?: string
        description?: string
        url?: string
    }
}
