export async function getPDFTitle(pdf) {
    const page = await pdf.getPage(1)
    const pageContent = await (await page.getTextContent()).items
    let currentMaxFontSize = 0
    let pdfTitle = ''

    for (const item of pageContent) {
        if (item.transform.some((value) => value < 0)) {
            continue
        } else {
            if (item.height > currentMaxFontSize) {
                currentMaxFontSize = item.height
            }
        }
    }
    for (const item of pageContent) {
        if (item.transform.some((value) => value < 0)) {
            continue
        } else {
            if (pdfTitle.length > 0 && item.height === currentMaxFontSize) {
                pdfTitle = pdfTitle + ' ' + item.str
            } else if (
                pdfTitle.length === 0 &&
                item.height === currentMaxFontSize
            ) {
                pdfTitle = item.str
            } else if (
                pdfTitle.length > 0 &&
                item.height < currentMaxFontSize
            ) {
                break
            }
            // } else if (item.height < currentMaxFontSize) {
            //     break
            // }
        }
    }
    return pdfTitle
}
