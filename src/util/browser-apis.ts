/**
 * Return the WebExtension API object available in the current extension page.
 *
 * Firefox exposes the promise-based API as `browser`, while Chromium exposes
 * the callback-compatible API as `chrome`. The MV3 options/dashboard pages
 * must not assume that the Firefox global exists.
 */
export function getBrowserAPIs(
    browserAPIs: typeof chrome | undefined,
    chromeAPIs: typeof chrome = chrome,
): typeof chrome {
    return browserAPIs?.runtime != null ? browserAPIs : chromeAPIs
}
