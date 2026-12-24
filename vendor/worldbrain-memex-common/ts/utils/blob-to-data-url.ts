export const blobToDataUrl = async (blob: Blob): Promise<string> =>
    new Promise((res, rej) => {
        const reader = new FileReader()
        reader.onload = () => res(reader.result.toString())
        reader.onerror = () => rej(reader.error)
        reader.readAsDataURL(blob)
    })

export function dataUrlToBlob(dataurl) {
    const parts = dataurl.split(',')
    const byteString = atob(parts[1])
    const mime = parts[0].split(':')[1].split(';')[0]
    const buffer = new Uint8Array(byteString.length)

    for (let i = 0; i < byteString.length; i++) {
        buffer[i] = byteString.charCodeAt(i)
    }

    return new Blob([buffer], { type: mime })
}

export function dataUriToCanvas(dataUri: string): Promise<HTMLCanvasElement> {
    return new Promise((resolve, reject) => {
        const image = new Image()
        image.onload = () => {
            const pixelRatio = window.devicePixelRatio || 1
            const canvas = document.createElement('canvas')
            const context = canvas.getContext('2d')

            if (!context) {
                reject(new Error('Canvas 2d context is not supported.'))
                return
            }

            image.width = image.width / pixelRatio
            image.height = image.height / pixelRatio

            canvas.width = image.width
            canvas.height = image.height
            context.drawImage(image, 0, 0, image.width, image.height)
            resolve(canvas)
        }

        image.onerror = () => {
            reject(new Error('Failed to load the image.'))
        }

        image.src = dataUri
    })
}
