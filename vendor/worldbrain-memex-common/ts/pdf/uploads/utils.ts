import StorageManager from '@worldbrain/storex/ts'
import {
    TokenErrorResponse,
    VerifyTokenSuccess,
    verifyTokenWithErrorResponse,
} from '../../utils/secure-tokens'
import {
    PdfGetUploadStatusTokenData,
    PdfUpdateUploadStatusTokenData,
} from './types'

export type UpdatePdfUploadStatusTokenError = {
    error: 'token-error'
    response: TokenErrorResponse
}
export async function updatePdfUploadStatus(params: {
    secretPlain: string
    tokenString: string | null
    storageManager: StorageManager
}): Promise<
    { error: null | 'invalid-upload-id' } | UpdatePdfUploadStatusTokenError
> {
    const tokenResult =
        await verifyTokenWithErrorResponse<PdfUpdateUploadStatusTokenData>({
            tokenString: params.tokenString,
            secretPlain: params.secretPlain,
            expected: { type: 'update-upload-status' },
        })
    if (tokenResult.error) {
        return {
            error: 'token-error',
            response: tokenResult as TokenErrorResponse,
        }
    }
    const tokenData = (
        tokenResult as VerifyTokenSuccess<PdfUpdateUploadStatusTokenData>
    ).data
    const existingUploadEntry = await params.storageManager.operation(
        'findObject',
        'uploadAuditLogEntry',
        {
            uploadId: tokenData.uploadId,
        },
    )
    if (!existingUploadEntry) {
        return { error: 'invalid-upload-id' }
    }
    await params.storageManager.operation(
        'updateObjects',
        'uploadAuditLogEntry',
        {
            uploadId: tokenData.uploadId,
        },
        {
            status: tokenData.status,
        },
    )
    return { error: null }
}

export type GetPdfUploadStatusTokenError = {
    error: 'token-error'
    response: TokenErrorResponse
}
export async function getPdfUploadStatus(params: {
    secretPlain: string
    tokenString: string | null
    storageManager: StorageManager
}): Promise<
    | { error: null; status: string }
    | { error: 'invalid-upload-id' }
    | GetPdfUploadStatusTokenError
> {
    const tokenResult =
        await verifyTokenWithErrorResponse<PdfGetUploadStatusTokenData>({
            tokenString: params.tokenString,
            secretPlain: params.secretPlain,
            expected: { type: 'get-upload-status' },
        })
    if (tokenResult.error) {
        return {
            error: 'token-error',
            response: tokenResult as TokenErrorResponse,
        }
    }
    const tokenData = (
        tokenResult as VerifyTokenSuccess<PdfGetUploadStatusTokenData>
    ).data
    const existingUploadEntry = await params.storageManager.operation(
        'findObject',
        'uploadAuditLogEntry',
        {
            uploadId: tokenData.uploadId,
        },
    )
    if (!existingUploadEntry) {
        return { error: 'invalid-upload-id' }
    }
    return {
        error: null,
        status: existingUploadEntry.status,
    }
}
