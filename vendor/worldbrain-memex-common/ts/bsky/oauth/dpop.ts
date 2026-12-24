import { randomBytes, generateKeyPairSync, createSign } from 'crypto'
import { BSKY_TOKEN_URL } from '../constants'

export interface DPoPProof {
    proof: string
    privateKey: string
}

/**
 * Converts a DER signature to a JOSE signature.
 *
 * This is needed as the node crypto library spits out a ASN.1/DER format signature, which is NOT what we want.
 * We have to manually convert it to the raw R+S format that JWT ES256 signatures expect.
 *
 * Such a PITA!!!
 */
function derToJose(signature: Buffer): string {
    // Ensure we have a valid DER signature
    if (signature[0] !== 0x30) {
        throw new Error(
            `Invalid DER signature format: expected 0x30, got ${signature[0].toString(
                16,
            )}`,
        )
    }

    let offset = 2
    let sequenceLength = signature[1]

    if (sequenceLength === 0x81) {
        offset += 1
    } else if (sequenceLength === 0x82) {
        offset += 2
    }

    // Ensure we have an integer
    if (signature[offset] !== 0x02) {
        throw new Error(
            `Invalid DER signature format: missing first integer marker (got ${signature[
                offset
            ].toString(16)})`,
        )
    }

    // Get R
    let rLength = signature[offset + 1]
    offset += 2
    let r = signature.slice(offset, offset + rLength)
    offset += rLength

    // Ensure we have an integer
    if (signature[offset] !== 0x02) {
        throw new Error(
            'Invalid DER signature format: missing second integer marker',
        )
    }

    // Get S
    let sLength = signature[offset + 1]
    offset += 2
    let s = signature.slice(offset, offset + sLength)

    // Pad r and s with leading zeros if needed to make them 32 bytes each
    let rPadded = Buffer.alloc(32, 0)
    let sPadded = Buffer.alloc(32, 0)

    // Remove leading zeros from r and s before copying
    let rStart = r[0] === 0x00 ? 1 : 0
    let sStart = s[0] === 0x00 ? 1 : 0

    r.slice(rStart).copy(rPadded, 32 - (r.length - rStart))
    s.slice(sStart).copy(sPadded, 32 - (s.length - sStart))

    return Buffer.concat([rPadded, sPadded]).toString('base64url')
}

export function generateDPoPProof(nonce?: string): DPoPProof {
    let { privateKey, publicKey } = generateKeyPairSync('ec', {
        namedCurve: 'prime256v1',
    })

    // Create JWT components
    let header = {
        typ: 'dpop+jwt',
        alg: 'ES256',
        jwk: {
            ...publicKey.export({ format: 'jwk' }),
            use: 'sig',
        },
    }
    let payload: any = {
        htm: 'POST',
        htu: BSKY_TOKEN_URL,
        jti: randomBytes(16).toString('hex'),
        iat: Math.floor(Date.now() / 1000),
    }

    if (nonce) {
        payload.nonce = nonce
    }

    let encodedHeader = Buffer.from(JSON.stringify(header)).toString(
        'base64url',
    )
    let encodedPayload = Buffer.from(JSON.stringify(payload)).toString(
        'base64url',
    )

    let toSign = `${encodedHeader}.${encodedPayload}`

    let derSignature = createSign('SHA256').update(toSign).sign(privateKey)
    let joseSignature = derToJose(derSignature)

    let proof = `${encodedHeader}.${encodedPayload}.${joseSignature}`

    return {
        proof,
        privateKey: privateKey
            .export({ format: 'pem', type: 'pkcs8' })
            .toString(),
    }
}
