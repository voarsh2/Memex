// There's nowhere to upload to until the new backend exists, so pictures stay
// inside the note. Turning this on replaces them with their cloud ID.
// TODO(backend): keep the local copy AND upload, rather than swapping the
//  picture for a cloud ID that leaves nothing on this machine.
export const IMAGE_UPLOADS_ENABLED: boolean = false

export function processCommentForImageUpload(
    comment,
    normalizedUrl?,
    annotationUrl?,
    imageSupport?,
    noUpload?,
) {
    let htmlContent = comment
    // Convert the string to a DOM object
    let parser = new DOMParser()
    let doc = parser.parseFromString(htmlContent, 'text/html')

    ///  IMAGE PROCESSING
    // Select all image tags
    let images = Array.from(doc.querySelectorAll('img'))

    for (let img of images) {
        let src = img.getAttribute('src')
        let remoteid = img.getAttribute('remoteid')

        // Check if src and temp-src are different
        if (remoteid && src !== remoteid) {
            // Kick off the upload process asynchronously without awaiting it
            if (IMAGE_UPLOADS_ENABLED && !noUpload) {
                img.setAttribute('src', remoteid)
                uploadImageToServer({
                    id: remoteid,
                    image: src,
                    imageSupport: imageSupport,
                    normalizedPageUrl: normalizedUrl ?? null,
                    annotationUrl: annotationUrl ?? null,
                })
                img.setAttribute('src', remoteid)
            }
        }
    }

    /// ENRICH RELATIVE URLS

    let ahrefs = Array.from(doc.querySelectorAll('a'))

    for (let a of ahrefs) {
        let href = a.getAttribute('href')
        if (href && href.startsWith('/')) {
            // Parse the normalizedUrl to get the domain
            const normalizedUrlObj = new URL(normalizedUrl) // Using a dummy base for relative URLs
            const domain = normalizedUrlObj.hostname // Extracts the domain part
            const protocol = normalizedUrlObj.protocol // Extracts the domain part

            // Use the domain in the href
            a.setAttribute('href', `${protocol}//${domain}${href}`)
        }
    }

    // Convert the modified DOM back to string, if needed
    let updatedHtmlContent = new XMLSerializer().serializeToString(doc)

    updatedHtmlContent = doc.body.innerHTML

    return updatedHtmlContent
}

async function uploadImageToServer({
    id,
    image,
    imageSupport,
    normalizedPageUrl,
    annotationUrl,
}) {
    try {
        await imageSupport.uploadImage({
            id: id,
            image: image,
            normalizedPageUrl: normalizedPageUrl ?? null,
            annotationUrl: annotationUrl ?? null,
        })
    } catch (e) {
        console.error(e)
    }
}
