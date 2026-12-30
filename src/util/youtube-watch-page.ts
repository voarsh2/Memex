/** What is read from a video's watch page */

export async function fetchWatchPage(videoId: string): Promise<string> {
    const response = await fetch(`https://www.youtube.com/watch?v=${videoId}`)
    if (!response.ok) {
        throw new Error(`YouTube answered ${response.status}`)
    }
    return response.text()
}

export interface Chapter {
    title: string
    /** In seconds, as is the end */
    start: number
    end: number
}

export function readChapters(page: string): Chapter[] {
    const titles = new Map<number, string>()
    for (const [, title, millis] of page.matchAll(
        /"chapterRenderer":\{"title":\{"simpleText":("(?:[^"\\]|\\.)*")\},"timeRangeStartMillis":(\d+)/g,
    )) {
        titles.set(Number(millis) / 1000, JSON.parse(title))
    }
    const duration = Number(page.match(/"lengthSeconds":"(\d+)"/)?.[1])
    const starts = [...titles.keys()].sort((a, b) => a - b)
    return starts.map((start, i) => ({
        title: titles.get(start),
        start,
        end: starts[i + 1] ?? duration,
    }))
}
