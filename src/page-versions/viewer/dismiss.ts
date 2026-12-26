/**
 * A copy can't run the page's scripts, so whatever floated over the page when
 * it was saved can't be closed. The reader picks it out instead: the next click
 * hides the floating box it lands in. The stored copy is unchanged
 */
let pendingCleanup: (() => void) | undefined

export function dismissOnNextClick(done: (wasHidden: boolean) => void) {
    pendingCleanup?.()
    let active = true
    let timer: ReturnType<typeof setTimeout> | undefined
    const onClick = (event: MouseEvent) => {
        if (!active) {
            return
        }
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
        if (!active) {
            return
        }
        active = false
        if (timer) {
            clearTimeout(timer)
        }
        document.removeEventListener('click', onClick, true)
        document.body.style.cursor = ''
        if (pendingCleanup === stop) {
            pendingCleanup = undefined
        }
    }
    // The button which started this is still being clicked
    timer = setTimeout(() => {
        if (!active) {
            return
        }
        document.addEventListener('click', onClick, true)
        document.body.style.cursor = 'crosshair'
    })
    pendingCleanup = stop
    return stop
}

function floatingBox(element: HTMLElement): HTMLElement | null {
    for (let at = element; at && at !== document.body; at = at.parentElement) {
        if (/absolute|fixed|sticky/.test(getComputedStyle(at).position)) {
            return at
        }
    }
    return null
}
