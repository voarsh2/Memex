export const DETECTION_EL_ID = '__memex-ext-installed-detection-element'
export const EXTENSION_ID_EL = '__memex-extension-id-development'

export function injectMemexExtDetectionEl() {
    const detectionEl = document.createElement('div')
    detectionEl.id = DETECTION_EL_ID
    detectionEl.setAttribute('style', 'display: none !important;')
    document.body.appendChild(detectionEl)
}

export function doesMemexExtDetectionElExist(): boolean {
    const detectionEl = document.getElementById(DETECTION_EL_ID)
    return detectionEl != null
}

export function removeMemexExtDetectionEl() {
    const detectionEl = document.getElementById(DETECTION_EL_ID)
    detectionEl?.remove()
}
