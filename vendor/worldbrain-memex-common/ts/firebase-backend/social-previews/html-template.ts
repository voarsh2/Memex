import { getListShareUrl, getNoteShareUrl } from '../../content-sharing/utils'
import type { AutoPk } from '../../storage/types'
import type {
    SharedAnnotation,
    SharedList,
    SharedListEntry,
    SharedPageInfo,
} from '../../content-sharing/types'
import {
    LIST_DESCRIPTION_FALLBACK,
    PAGE_DESCRIPTION_FALLBACK,
    PAGE_TITLE_FALLBACK,
    PRELOADED_ANNOT_DATA_VAR,
    PRELOADED_LIST_DATA_VAR,
    PRELOADED_LIST_ENTRY_DATA_VAR,
    PRELOADED_PAGE_DATA_VAR,
} from './constants'
import { JSDOM } from 'jsdom'

// TODO: share this with the web UI frontend build - stolen from that template
export const renderTemplate = (params: {
    bundleSrcs: string[]
    ogImgSrc?: string
    pageData?: SharedPageInfo & {
        id: AutoPk
        creator: AutoPk
        sourceUrl: string
    }
    listData?: SharedList & { id: AutoPk; creator: AutoPk }
    listEntryData?: SharedListEntry & {
        id: AutoPk
        creator: AutoPk
        description?: string
    }
    annotationData?: SharedAnnotation & { id: AutoPk; creator: AutoPk }
}) => {
    let ogTags: string
    let domain: string = ''
    let listDescription =
        params.listData?.description ?? LIST_DESCRIPTION_FALLBACK

    if (params.listEntryData?.description) {
        const dom = new JSDOM(listDescription)
        const cleanListDescription =
            dom?.window.document.body?.textContent || ''
        listDescription =
            cleanListDescription?.length > 200
                ? cleanListDescription?.slice(0, 200) + '...'
                : cleanListDescription
    } else {
        listDescription = LIST_DESCRIPTION_FALLBACK
    }

    if (params.pageData) {
        domain = new URL(params.pageData.sourceUrl).hostname
        if (domain.startsWith('www.')) {
            domain = domain.replace('www.', '')
        }
        domain = domain[0].toUpperCase() + domain.substring(1)
    }

    if (params.pageData && params.annotationData) {
        ogTags = `<meta property="og:title" content="${
            params.pageData.fullTitle
        }" />
        <meta property="twitter:title" content="${params.pageData.fullTitle}" />
        <meta property="og:description" content="${
            params.pageData.originalUrl
        }" />
        <meta property="og:url" content="${getNoteShareUrl({
            remoteAnnotationId: params.annotationData.id.toString(),
        })}" />
        `
    } else if (params.listData && params.listEntryData) {
        // NOTE: This is the page link case
        ogTags = `<meta property="og:url" content="${
            params.listEntryData.originalUrl
        }" />
        <meta property="og:title" content="${
            params.listEntryData.entryTitle ?? PAGE_TITLE_FALLBACK
        }" />
        <meta property="twitter:title" content="${
            params.listEntryData.entryTitle ?? PAGE_TITLE_FALLBACK
        }" />
        <meta property="og:description" content="${domain && domain + ' · '}${
            listDescription ?? domain
                ? domain + ' · ' + PAGE_DESCRIPTION_FALLBACK
                : PAGE_DESCRIPTION_FALLBACK
        }" />
        `
    } else if (params.listData) {
        ogTags = `<meta property="og:url" content="${getListShareUrl({
            remoteListId: params.listData.id.toString(),
        })}" />
        <meta property="og:title" content="${params.listData.title}" />
        <meta property="twitter:title" content="${params.listData.title}" />
        <meta property="og:description" content="${
            listDescription ?? LIST_DESCRIPTION_FALLBACK
        }" />
        `
    } else {
        ogTags = ''
    }

    if (params.ogImgSrc) {
        ogTags += `
    <meta property="og:image" content="${params.ogImgSrc}" />
    <meta property="twitter:image" content="${params.ogImgSrc}" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    `
    }

    return `
<!DOCTYPE html>
<html lang="en">
    <head>
        ${ogTags}
        <meta property="og:type" content="website" />

        <meta charset="utf-8" />
        <link rel="shortcut icon" href="/favicon.ico" />
        <meta name="twitter:card" content="summary_large_image" />
        <meta
            name="viewport"
            content="width=device-width, initial-scale=1, shrink-to-fit=no"
        />
        <meta name="theme-color" content="#000000" />
        <link rel="manifest" href="/manifest.json" />
        <title>Memex Social</title>
        <!-- Fathom - beautiful, simple website analytics -->
        <script
            src="https://cdn.usefathom.com/script.js"
            data-site="DMISDGUR"
            defer
        ></script>
        <!-- / Fathom -->
        <style>
            * {
                font-family: 'Satoshi', sans-serif;
                font-feature-settings: 'pnum' on, 'lnum' on, 'case' on,
                    'ss03' on, 'ss04' on, 'liga' off;
            }
            @font-face {
                font-family: 'Satoshi';
                src: url('/fonts/Satoshi/Satoshi-Variable.woff') format('woff'),
                    url('/fonts/Satoshi/Satoshi-Variable.ttf')
                        format('truetype');
                font-weight: 300;
                font-display: swap;
                font-style: normal;
            }

            @font-face {
                font-family: 'Satoshi';
                src: url('/fonts/Satoshi/Satoshi-VariableItalic.woff')
                        format('woff'),
                    url('/fonts/Satoshi/Satoshi-VariableItalic.ttf')
                        format('truetype');
                font-weight: 300;
                font-display: swap;
                font-style: italic;
            }

            @font-face {
                font-family: 'Satoshi';
                src: url('/fonts/Satoshi/Satoshi-Light.woff') format('woff'),
                    url('/fonts/Satoshi/Satoshi-Light.ttf') format('truetype');
                font-weight: 300;
                font-display: swap;
                font-style: normal;
            }

            @font-face {
                font-family: 'Satoshi';
                src: url('/fonts/Satoshi/Satoshi-LightItalic.woff')
                        format('woff'),
                    url('/fonts/Satoshi/Satoshi-LightItalic.ttf')
                        format('truetype');
                font-weight: 300;
                font-display: swap;
                font-style: italic;
            }

            @font-face {
                font-family: 'Satoshi';
                src: url('/fonts/Satoshi/Satoshi-Regular.woff') format('woff'),
                    url('/fonts/Satoshi/Satoshi-Regular.ttf') format('truetype');
                font-weight: 400;
                font-display: swap;
                font-style: normal;
            }

            @font-face {
                font-family: 'Satoshi';
                src: url('/fonts/Satoshi/Satoshi-Italic.woff') format('woff'),
                    url('/fonts/Satoshi/Satoshi-Italic.ttf') format('truetype');
                font-weight: 400;
                font-display: swap;
                font-style: italic;
            }

            @font-face {
                font-family: 'Satoshi';
                src: url('/fonts/Satoshi/Satoshi-Medium.woff') format('woff'),
                    url('/fonts/Satoshi/Satoshi-Medium.ttf') format('truetype');
                font-weight: 500;
                font-display: swap;
                font-style: normal;
            }

            @font-face {
                font-family: 'Satoshi';
                src: url('/fonts/Satoshi/Satoshi-MediumItalic.woff')
                        format('woff'),
                    url('/fonts/Satoshi/Satoshi-MediumItalic.ttf')
                        format('truetype');
                font-weight: 500;
                font-display: swap;
                font-style: italic;
            }

            @font-face {
                font-family: 'Satoshi';
                src: url('/fonts/Satoshi/Satoshi-Bold.woff') format('woff'),
                    url('/fonts/Satoshi/Satoshi-Bold.ttf') format('truetype');
                font-weight: 700;
                font-display: swap;
                font-style: normal;
            }

            @font-face {
                font-family: 'Satoshi';
                src: url('/fonts/Satoshi/Satoshi-BoldItalic.woff')
                        format('woff'),
                    url('/fonts/Satoshi/Satoshi-BoldItalic.ttf')
                        format('truetype');
                font-weight: 700;
                font-display: swap;
                font-style: italic;
            }

            @font-face {
                font-family: 'Satoshi';
                src: url('/fonts/Satoshi/Satoshi-Black.woff') format('woff'),
                    url('/fonts/Satoshi/Satoshi-Black.ttf') format('truetype');
                font-weight: 900;
                font-display: swap;
                font-style: normal;
            }

            @font-face {
                font-family: 'Satoshi';
                src: url('/fonts/Satoshi/Satoshi-BlackItalic.woff')
                        format('woff'),
                    url('/fonts/Satoshi/Satoshi-BlackItalic.ttf')
                        format('truetype');
                font-weight: 900;
                font-display: swap;
                font-style: italic;
            }
        </style>
        ${/* Add script+link tags for all the bundles. */ ''}
        ${params.bundleSrcs
            .map((bundleSrc) => {
                if (bundleSrc.endsWith('.css')) {
                    return `<link href="/${bundleSrc}" rel="stylesheet">`
                } else if (bundleSrc.endsWith('.js')) {
                    return `<script defer="defer" src="/${bundleSrc}"></script>`
                }
                return null
            })
            .filter((tag) => !!tag)
            .join('')}
        ${
            /* Add the preloaded data to document scope so runtime JS can use it instead of querying DB. */ ''
        }
        <script>
        ${
            params.annotationData
                ? `document.${PRELOADED_ANNOT_DATA_VAR} = ${JSON.stringify(
                      params.annotationData,
                  )};`
                : ''
        }
        ${
            params.pageData
                ? `document.${PRELOADED_PAGE_DATA_VAR} = ${JSON.stringify(
                      params.pageData,
                  )};`
                : ''
        }
        ${
            params.listData
                ? `document.${PRELOADED_LIST_DATA_VAR} = ${JSON.stringify(
                      params.listData,
                  )}`
                : ''
        }
        ${
            params.listEntryData
                ? `document.${PRELOADED_LIST_ENTRY_DATA_VAR} = ${JSON.stringify(
                      params.listEntryData,
                  )}`
                : ''
        }
        </script>
    </head>

    <body>
        <noscript>You need to enable JavaScript to run this app.</noscript>
        <div style="height: 100%; width: 100%" id="root"></div>
    </body>
</html>
`
}
