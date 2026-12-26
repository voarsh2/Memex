import {
    createCache,
    createMirror,
    rebuildIntoSandboxedIframe,
} from 'rrweb-snapshot'
import * as Global from 'src/content-scripts/content_script/global'
import { runInBackground, setupRpcConnection } from 'src/util/webextensionRPC'
import {
    embedAssets,
    unpackArchive,
} from '@worldbrain/memex-common/ts/page-versions/archive'
import type { PageArchive } from '@worldbrain/memex-common/ts/page-versions/types'
import type { PageVersionsRemoteInterface } from '../types'
import {
    findQuote,
    quoteText,
} from '@worldbrain/memex-common/ts/page-versions/find-quote'
import { showBanner } from './banner'

async function show() {
    setupRpcConnection({
        browserAPIs: chrome,
        sideName: 'content-script-global',
        role: 'content',
    })
    const about = document.getElementById('about')
    const params = new URLSearchParams(location.hash.slice(1))
    const background = runInBackground<PageVersionsRemoteInterface>()

    let id = params.get('id')
    if (!id && params.get('url')) {
        id = (await background.listPageVersions(params.get('url')))[0]?.id
    }
    const stored = id && (await background.getPageArchive({ id }))
    if (!stored) {
        about.textContent =
            'There is no saved copy of this page yet. One is taken when you next visit it.'
        return
    }
    const archive = await unpackArchive(await (await fetch(stored)).blob())
    const copies = await background.listPageVersions(archive.url)

    // The address now says which page this is, for all that runs below
    history.replaceState(
        null,
        '',
        '#' + new URLSearchParams({ id, url: archive.url }).toString(),
    )
    render(archive)
    document.title = archive.title
    await showBanner({ archive, copies, shownId: id, background })

    const { inPageUI } = await Global.main({
        loadRemotely: false,
        isRpcSetUp: true,
    })
    await inPageUI.showHighlights()
    await inPageUI.showSidebar()

    const quote = quoteText(params.get('quote') ?? '')
    if (quote) {
        findQuote(
            document,
            quote,
        )?.startContainer.parentElement?.scrollIntoView({ block: 'center' })
    }
}

/**
 * Puts the copy in place of this page's own content, where the in-page UI can
 * work on it as on a live page. The extension's content security policy stops
 * anything in it from running
 */
function render(archive: PageArchive) {
    const { iframe } = rebuildIntoSandboxedIframe(embedAssets(archive), {
        root: document.body,
        cache: createCache(),
        mirror: createMirror(),
        hackCss: true,
    })
    const copy = iframe.contentDocument
    // Would move the tab elsewhere, or change what this page's own files are
    copy.querySelectorAll(
        'script, base, meta[http-equiv], object, embed',
    ).forEach((element) => element.remove())
    copy.querySelectorAll('iframe').forEach((element) =>
        element.setAttribute('sandbox', ''),
    )
    for (const { name, value } of Array.from(copy.documentElement.attributes)) {
        document.documentElement.setAttribute(name, value)
    }
    const head = document.adoptNode(copy.head)
    const body = document.adoptNode(copy.body)
    document.head.replaceWith(head)
    document.body.replaceWith(body)
    document.addEventListener('submit', (event) => event.preventDefault(), true)
}

show().catch((err) => {
    console.error(err)
    const about = document.getElementById('about')
    if (about) {
        about.textContent = `The saved copy could not be shown: ${err.message}`
    }
})
