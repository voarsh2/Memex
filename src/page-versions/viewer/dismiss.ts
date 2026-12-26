/**
 * A copy can't run the page's scripts, so whatever floated over the page when
 * it was saved can't be closed. The reader picks it out instead: the next click
 * hides the floating box it lands in. The stored copy is unchanged
 */
export function dismissOnNextClick(done: (wasHidden: boolean) => void) {
    const onClick = (event: MouseEvent) => {
        // Memex's own panels are not the page's
        const isOwn = event
            .composedPath()
            .some((node) => (node as Element).id?.startsWith('memex-'))
        if (isOwn) {
            return
        }
        event.preventDefault()
        event.stopPropagation()
        const box = floatingBox(event.target as HTMLElement)
        box?.style.setProperty('display', 'none', 'important')
        stop()
        done(!!box)
    }
    const stop = () => {
        document.removeEventListener('click', onClick, true)
        document.body.style.cursor = ''
    }
    // The button which started this is still being clicked
    setTimeout(() => {
        document.addEventListener('click', onClick, true)
        document.body.style.cursor = 'crosshair'
    })
}

function floatingBox(element: HTMLElement): HTMLElement | null {
    for (let at = element; at && at !== document.body; at = at.parentElement) {
        if (/absolute|fixed|sticky/.test(getComputedStyle(at).position)) {
            return at
        }
    }
    return null
}
