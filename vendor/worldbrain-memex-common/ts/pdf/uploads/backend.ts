import type StorageManager from '@worldbrain/storex/ts'
import { signToken } from '../../utils/secure-tokens'
import type {
    PdfDownloadTokenData,
    PdfUploadBackendInterface,
    PdfUploadTokenData,
} from './types'
import {
    SharedContentLocator,
    SharedListRole,
    SharedListRoleID,
} from '../../content-sharing/types'
import { LocationSchemeType } from '../../personal-cloud/storage/types'

export class PdfUploadBackend implements PdfUploadBackendInterface {
    private secret: Uint8Array

    constructor(
        public options: {
            storageManager: StorageManager
            secretPlainText: string
            getCurrentUserId(): Promise<null | string | number>
        },
    ) {
        this.secret = new TextEncoder().encode(options.secretPlainText)
    }

    requestDownload: PdfUploadBackendInterface['requestDownload'] = async (
        params,
    ) => {
        const userId = await this.options.getCurrentUserId()
        if (!userId) {
            return { error: 'not-authenticated' }
        }

        // If listId is provided, ensure a valid list role exists for the current user
        if (params.listId != null) {
            const listRoles: SharedListRole[] =
                await this.options.storageManager.operation(
                    'findObjects',
                    'sharedListRoleByUser',
                    {
                        user: userId,
                        sharedList: params.listId,
                    },
                )
            if (
                listRoles.filter(
                    (role) => role.roleID >= SharedListRoleID.Commenter,
                ).length === 0
            ) {
                return { error: 'not-authenticated' }
            }
        } else {
            // Else ensure a PDF upload locator exists with the current user as the creator
            const sharedLocators: SharedContentLocator[] =
                await this.options.storageManager.operation(
                    'findObjects',
                    'sharedContentLocator',
                    {
                        creator: userId,
                        location: params.uploadId,
                        locationScheme: LocationSchemeType.UploadStorage,
                    },
                )
            if (sharedLocators.length === 0) {
                return { error: 'not-authenticated' }
            }
        }

        const existingUploadEntry = await this.options.storageManager.operation(
            'findObject',
            'uploadAuditLogEntry',
            {
                uploadId: params.uploadId,
            },
        )
        if (!existingUploadEntry) {
            return { error: 'id-does-not-exist' }
        }
        const tokenData: PdfDownloadTokenData = {
            type: 'download',
            uploadId: params.uploadId,
        }

        const token = await signToken({
            data: tokenData,
            expiration: '5m',
            secret: this.secret,
        })

        return {
            error: null,
            token,
        }
    }

    requestUpload: PdfUploadBackendInterface['requestUpload'] = async (
        params,
    ) => {
        const userId = await this.options.getCurrentUserId()
        if (!userId) {
            return { error: 'not-authenticated' }
        }
        const existingUploadEntry = await this.options.storageManager.operation(
            'findObject',
            'uploadAuditLogEntry',
            {
                uploadId: params.uploadId,
            },
        )
        if (existingUploadEntry) {
            return { error: 'id-exists' }
        }
        const tokenData: PdfUploadTokenData = {
            type: 'upload',
            uploadId: params.uploadId,
        }

        const token = await signToken({
            data: tokenData,
            expiration: '5m',
            secret: this.secret,
        })
        await this.options.storageManager.operation(
            'createObject',
            'uploadAuditLogEntry',
            {
                user: userId,
                createdWhen: Date.now(),
                uploadType: 'pdf',
                uploadId: params.uploadId,
                status: 'uploading',
            },
        )

        return {
            error: null,
            token,
        }
    }
}
