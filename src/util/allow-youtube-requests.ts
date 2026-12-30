/**
 * YouTube refuses these two requests as an extension makes them, so for them
 * alone, made by this extension, a header is set: the transcript's request says
 * it is from YouTube, and the embedded player's is told it is shown on the web
 * address which browsers give each extension
 */
export async function allowYoutubeRequests(browser: any) {
    const setHeader = (
        id: number,
        urlFilter: string,
        resourceType: string,
        header: string,
        value: string,
    ) => ({
        id,
        condition: {
            urlFilter,
            initiatorDomains: [browser.runtime.id],
            resourceTypes: [resourceType],
        },
        action: {
            type: 'modifyHeaders',
            requestHeaders: [{ header, operation: 'set', value }],
        },
    })
    const rules = [
        setHeader(
            1,
            '||youtube.com/youtubei/v1/player',
            'xmlhttprequest',
            'origin',
            'https://www.youtube.com',
        ),
        setHeader(
            2,
            '||youtube.com/embed/',
            'sub_frame',
            'referer',
            `https://${browser.runtime.id}.chromiumapp.org/`,
        ),
    ]
    await browser.declarativeNetRequest.updateSessionRules({
        removeRuleIds: rules.map((rule) => rule.id),
        addRules: rules,
    })
}
