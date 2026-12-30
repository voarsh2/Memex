/**
 * Pictures of a video from the previews YouTube shows over its seek bar, so
 * the video being watched is not touched. They come in sheets of small frames
 *
 * TODO: maybe a background tab, for sharper pictures than these (320x180 at
 * most). Untried: browsers hold back video in hidden tabs, and it would play
 * adverts. A hidden player of our own is the other way
 */
import { fetchWatchPage } from './youtube-watch-page'
import { blobToDataUrl } from '@worldbrain/memex-common/ts/utils/blob-to-data-url'

interface Storyboard {
    width: number
    height: number
    count: number
    columns: number
    rows: number
    /** Milliseconds between frames */
    interval: number
    sheetUrl: (sheet: number) => string
}

/**
 * The largest previews in YouTube's description of them: an address, then for
 * each size "width#height#count#columns#rows#interval#name#signature"
 */
export function readStoryboard(spec: string): Storyboard | null {
    const [address, ...sizes] = spec.split('|')
    let largest: Storyboard | null = null
    sizes.forEach((size, level) => {
        const [width, height, count, columns, rows, interval, name, signature] =
            size.split('#')
        // The smallest size has no times to its frames
        if (Number(interval) > 0) {
            largest = {
                width: Number(width),
                height: Number(height),
                count: Number(count),
                columns: Number(columns),
                rows: Number(rows),
                interval: Number(interval),
                sheetUrl: (sheet) =>
                    address
                        .replace('$L', String(level))
                        .replace('$N', name.replace('$M', String(sheet))) +
                    `&sigh=${signature}`,
            }
        }
    })
    return largest
}

/**
 * The description of the previews in a video's watch page. It lists a larger
 * size than the one YouTube tells its Android app, which the transcript uses
 */
export function findStoryboardSpec(page: string): string | null {
    const found = page.match(
        /"playerStoryboardSpecRenderer":\{"spec":("(?:[^"\\]|\\.)*")/,
    )
    return found && JSON.parse(found[1])
}

/** Where to find pictures spread evenly over part of a video */
export function chooseFrames(
    board: Storyboard,
    { from, to }: { from: number; to: number },
    wanted: number,
) {
    const perSheet = board.columns * board.rows
    const chosen = new Set<number>()
    for (let i = 0; i < wanted; i++) {
        const time = from + ((to - from) * (i + 0.5)) / wanted
        const index = Math.floor((time * 1000) / board.interval)
        chosen.add(Math.min(board.count - 1, index))
    }
    return [...chosen].map((index) => ({
        time: Math.floor((index * board.interval) / 1000),
        sheet: Math.floor(index / perSheet),
        x: (index % board.columns) * board.width,
        y: Math.floor((index % perSheet) / board.columns) * board.height,
    }))
}

/** Empty when the video has no previews, or they could not be had */
export async function fetchYoutubeFrames(
    videoId: string,
    range: { from: number; to: number },
    wanted = 16,
): Promise<Array<{ time: number; image: string }>> {
    try {
        const spec = findStoryboardSpec(await fetchWatchPage(videoId))
        const board = spec && readStoryboard(spec)
        if (!board) {
            return []
        }
        const sheets = new Map<number, ImageBitmap>()
        const frames: Array<{ time: number; image: string }> = []
        for (const { time, sheet, x, y } of chooseFrames(
            board,
            range,
            wanted,
        )) {
            if (!sheets.has(sheet)) {
                const response = await fetch(board.sheetUrl(sheet))
                if (!response.ok) {
                    throw new Error(`YouTube answered ${response.status}`)
                }
                sheets.set(
                    sheet,
                    await createImageBitmap(await response.blob()),
                )
            }
            const { width, height } = board
            const canvas = new OffscreenCanvas(width, height)
            canvas
                .getContext('2d')
                .drawImage(
                    sheets.get(sheet),
                    x,
                    y,
                    width,
                    height,
                    0,
                    0,
                    width,
                    height,
                )
            const blob = await canvas.convertToBlob({ type: 'image/jpeg' })
            frames.push({ time, image: await blobToDataUrl(blob) })
        }
        return frames
    } catch (err) {
        console.error('Could not get pictures of the video', err)
        return []
    }
}
