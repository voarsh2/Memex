/** The control on a page for going back to where it had been read or watched */
export function createProgressButton(onClick: () => void) {
    let host: HTMLDivElement | undefined

    return {
        show(text: string, title: string, done = false) {
            if (!host) {
                host = document.createElement('div')
                host.id = 'memex-reading-progress'
                const shadow = host.attachShadow({ mode: 'open' })
                const button = document.createElement('button')
                button.style.cssText =
                    'background:#20252d;color:white;border:1px solid #87909c;border-radius:8px;padding:10px 14px;font:14px system-ui;cursor:pointer'
                button.addEventListener('click', onClick)
                shadow.appendChild(button)
                host.style.cssText =
                    'position:fixed;bottom:16px;left:16px;z-index:2147483640'
                document.documentElement.appendChild(host)
            }
            const button = host.shadowRoot!.querySelector('button')!
            button.disabled = done
            button.style.cursor = done ? 'default' : 'pointer'
            button.textContent = text
            button.title = title
        },
        hide() {
            host?.remove()
            host = undefined
        },
    }
}
