// Web Crypto, which the web app's browser and the server both have
const base64url = (bytes: Uint8Array) =>
    btoa(String.fromCharCode(...bytes))
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '')

export async function generatePKCE(byteLength = 32) {
    const verifier = base64url(
        crypto.getRandomValues(new Uint8Array(byteLength)),
    )
    const digest = await crypto.subtle.digest(
        'SHA-256',
        new TextEncoder().encode(verifier),
    )

    return { verifier, challenge: base64url(new Uint8Array(digest)) }
}
