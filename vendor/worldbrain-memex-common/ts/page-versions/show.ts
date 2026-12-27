/**
 * Shows a stored page copy, for the extension's viewer and the web reader
 */
import {
    createCache,
    createMirror,
    rebuildIntoSandboxedIframe,
} from 'rrweb-snapshot'
import { embedAssets } from './archive'
import type { PageArchive } from './types'

/**
 * Builds the copy in a new frame at the end of `root`, which has to be on the
 * page already. The frame allows no scripts
 */
export function showArchiveInFrame(
    archive: PageArchive,
    root: HTMLElement,
): HTMLIFrameElement {
    const { iframe } = rebuildIntoSandboxedIframe(embedAssets(archive), {
        root,
        cache: createCache(),
        mirror: createMirror(),
        hackCss: true,
    })
    const copy = iframe.contentDocument!
    // Would move the tab elsewhere, or change what the showing page's files are
    copy.querySelectorAll(
        'script, base, meta[http-equiv], object, embed',
    ).forEach((element) => element.remove())
    copy.querySelectorAll('iframe').forEach((element) =>
        element.setAttribute('sandbox', ''),
    )
    return iframe
}
