export const PDF_VIEWER_HTML = 'pdfjs/viewer.html'
/**
 * Starts the address by which the page of an uploaded PDF is known. It only
 * names it: nothing is served there, so it must never be requested.
 * public/pdfjs/viewer.js has its own copy
 */
export const UPLOADED_PDF_ADDRESS = 'https://memex.cloud/'
/** Cache Storage, for a file too big to send to the viewer in a message */
export const STORED_PDF_CACHE = 'stored-pdfs'
