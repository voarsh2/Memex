import { randomBytes, createHash } from 'crypto'
import base64url from 'base64url'

export function generatePKCE(byteLength = 32) {
    const verifier = base64url(randomBytes(byteLength))
    const challenge = createHash('sha256').update(verifier).digest('base64url')

    return { verifier, challenge }
}
