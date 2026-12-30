/**
 * Whether an event came from a form field or from Memex's own UI, rather than
 * from the page's text. The whole path is read: Memex's UI is in shadow roots
 */
export function isFromFormFieldOrMemexUI(event: Event): boolean {
    return event.composedPath().some((target) => {
        const element = target as HTMLElement
        return (
            element.nodeName === 'INPUT' ||
            element.nodeName === 'TEXTAREA' ||
            element.isContentEditable ||
            /^memex-.+-container$/.test(element.id ?? '')
        )
    })
}
