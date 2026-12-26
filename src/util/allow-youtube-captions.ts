/**
 * YouTube refuses the player request when it says it comes from an extension,
 * so for that one request, made by this extension, it says YouTube instead
 */
export async function allowYoutubeCaptionRequests(browser: any) {
    const ruleId = 1
    await browser.declarativeNetRequest.updateSessionRules({
        removeRuleIds: [ruleId],
        addRules: [
            {
                id: ruleId,
                condition: {
                    urlFilter: '||youtube.com/youtubei/v1/player',
                    initiatorDomains: [browser.runtime.id],
                    resourceTypes: ['xmlhttprequest'],
                },
                action: {
                    type: 'modifyHeaders',
                    requestHeaders: [
                        {
                            header: 'origin',
                            operation: 'set',
                            value: 'https://www.youtube.com',
                        },
                    ],
                },
            },
        ],
    })
}
