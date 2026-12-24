import * as jose from 'jose'

export async function signToken(params: {
    data: { [key: string]: any }
    secret: Uint8Array
    expiration: string | number
}) {
    const alg = 'HS256'
    return new jose.SignJWT(params.data)
        .setProtectedHeader({ alg })
        .setIssuedAt()
        .setExpirationTime(params.expiration)
        .sign(params.secret)
}

export type VerifyTokenSuccess<T> = {
    error: null
    data: T
}
export async function verifyToken<T>(params: {
    token: string
    secret: Uint8Array
}): Promise<
    VerifyTokenSuccess<T> | { error: 'expired' | 'invalid-signature' }
> {
    try {
        return {
            error: null,
            data: ((await jose.jwtVerify(params.token, params.secret))
                .payload as unknown) as T,
        }
    } catch (err) {
        if (err.name === 'JWTExpired') {
            return { error: 'expired' }
        } else if (err.name === 'JWSSignatureVerificationFailed') {
            return { error: 'invalid-signature' }
        } else throw err
    }
}

export type TokenErrorResponse = {
    error:
        | 'missing-token'
        | 'expired-token'
        | 'invalid-token-signature'
        | 'invalid-token-type'
    errorText: string
    errorStatus: number
}
export async function verifyTokenWithErrorResponse<
    TokenData extends { type: string }
>(params: {
    secretPlain: string
    tokenString: string | null
    expected: Pick<TokenData, 'type'>
}): Promise<TokenErrorResponse | VerifyTokenSuccess<TokenData>> {
    if (!params.tokenString) {
        return {
            error: 'missing-token' as const,
            errorText: `Missing token query param 'token'`,
            errorStatus: 400,
        }
    }
    const secret = new TextEncoder().encode(params.secretPlain)
    const tokenResult = await verifyToken<TokenData>({
        token: params.tokenString,
        secret,
    })
    if (tokenResult.error === 'expired') {
        return {
            error: 'expired-token',
            errorText: `Token has expired`,
            errorStatus: 400,
        }
    }
    if (tokenResult.error === 'invalid-signature') {
        return {
            error: 'invalid-token-signature',
            errorText: `Invalid token signature`,
            errorStatus: 400,
        }
    }
    const { data } = tokenResult as VerifyTokenSuccess<TokenData>
    if (data.type !== params.expected.type) {
        return {
            error: 'invalid-token-type',
            errorText: `Invalid token type`,
            errorStatus: 400,
        }
    }
    return { error: null, data }
}
