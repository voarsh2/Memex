/** A stored version, gzipped as JSON */
export interface PageArchive {
    format: typeof ARCHIVE_FORMAT
    url: string
    title: string
    capturedAt: number
    tree: any
    /** Stylesheets as text and other files as data URLs, by their address */
    assets: { [url: string]: string }
}

export const ARCHIVE_FORMAT = 'rrweb-1'
