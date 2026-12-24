export function getTelegramUserDisplayName(
    document: Document,
    url: string,
): string {
    let title = ''

    if (url.includes('/k/')) {
        const titleSpan = document.getElementsByClassName('peer-title')
        for (let span of Array.from(titleSpan)) {
            const parent = span.parentElement
            if (!parent.classList.contains('row-title')) {
                title = (span as HTMLElement).innerText
            }
        }
    } else if (url.includes('/a/')) {
        const titleSpan = document.getElementsByClassName('fullName')
        for (let span of Array.from(titleSpan)) {
            const parent = span.parentElement
            const parentParent = parent.parentElement
            if (!parentParent.classList.contains('info-row')) {
                title = (span as HTMLElement).innerText
            }
        }
    }
    return title
}

export function convertMemexURLintoTelegramURL(fullPageURL: string): string {
    let originalURL = fullPageURL.replace('?user=', '/#@')
    return originalURL
}

export function convertTelegramURLintoMemexPageURL(
    telegramURL: string,
): string {
    let newURL = telegramURL

    if (telegramURL.includes('?')) {
        const tempURL = new URL(telegramURL)
        const paramsToDelete = []

        tempURL.searchParams.forEach((value, key) => {
            if (key !== 'user') {
                paramsToDelete.push(key)
            }
        })

        for (let key of paramsToDelete) {
            tempURL.searchParams.delete(key)
        }

        newURL = tempURL.toString()
    }

    if (telegramURL.includes('/#@')) {
        newURL = newURL.replace('/#@', '?user=')
    } else if (telegramURL.includes('/#-') && !telegramURL.includes('@')) {
        newURL = newURL.replace('/#-', '?user=')
    } else if (telegramURL.includes('/#') && !telegramURL.includes('@')) {
        newURL = newURL.replace('/#', '?user=')
    } else if (telegramURL.includes('#@')) {
        newURL = newURL.replace('#@', '?user=')
    }

    return newURL
}
