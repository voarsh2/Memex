import type firebaseModule from 'firebase-admin'
import {
    SignedDataVerifier,
    Environment,
} from '@apple/app-store-server-library'
import {
    VerificationException,
    VerificationStatus,
} from '@apple/app-store-server-library/dist/jws_verification'
import type {
    FunctionsConfigGetter,
    RequiredFunctionV2Modules,
} from '../firebase-backend/types'

const ROOT_CERT_STORAGE_DIR = 'WalkyTalky/'
const getRootCertPaths = (forXCode: boolean) =>
    !forXCode
        ? [
              ROOT_CERT_STORAGE_DIR + 'AppleComputerRootCertificate.cer',
              ROOT_CERT_STORAGE_DIR + 'AppleRootCA-G2.cer',
              ROOT_CERT_STORAGE_DIR + 'AppleRootCA-G3.cer',
              ROOT_CERT_STORAGE_DIR + 'AppleIncRootCertificate.cer',
          ]
        : [ROOT_CERT_STORAGE_DIR + 'StoreKitTestCertificate.cer']

export function validateiOSIAPTransaction(options: {
    firebase: typeof firebaseModule
    functions: RequiredFunctionV2Modules
    getConfig: FunctionsConfigGetter
    forXCode?: boolean
}) {
    return options.functions.https.onRequest(async (req, res) => {
        if (req.method !== 'POST') {
            res.status(400).send('Only POST requests are allowed')
            return
        }
        let jwsTransation = req.body as string
        if (typeof jwsTransation !== 'string' || jwsTransation.length === 0) {
            res.status(400).send('JWS transaction data is missing')
            return
        }
        let config = options.getConfig()
        let storageBucket = options.firebase.storage().bucket()

        let isProd = config.deployment?.environment === 'production'
        let bundleId = 'garden.memex.walkytalky'
        let appAppleId = isProd ? 6593660254 : undefined
        let environment = isProd ? Environment.PRODUCTION : Environment.SANDBOX
        if (options.forXCode) {
            environment = Environment.XCODE
        }

        // First get the Apple root certs from FB Storage
        let appleRootCAs: Buffer[]
        try {
            appleRootCAs = await Promise.all(
                getRootCertPaths(options.forXCode).map(async (filePath) => {
                    let [contentBuffer] = await storageBucket
                        .file(filePath)
                        .download()
                    return contentBuffer
                }),
            )
        } catch {
            res.status(500).send(
                'Could not find Apple root certificates on server - ensure they are uploaded',
            )
            return
        }

        let verifier = new SignedDataVerifier(
            appleRootCAs,
            true,
            environment,
            bundleId,
            appAppleId,
        )
        try {
            let verificationResult = await verifier.verifyAndDecodeTransaction(
                jwsTransation,
            )
            if (
                verificationResult.expiresDate &&
                verificationResult.expiresDate < Date.now()
            ) {
                res.status(400).send('JWS transaction has expired')
                return
            }
            if (
                verificationResult.revocationDate &&
                verificationResult.revocationDate < Date.now()
            ) {
                res.status(400).send('JWS transaction has been revoked')
                return
            }

            // If we get to here, everything went well
            res.status(200).end()
            return
        } catch (err) {
            if (!(err instanceof VerificationException)) {
                res.status(400).send('JWS transaction verification failed')
                return
            }

            switch (err.status) {
                case VerificationStatus.INVALID_CERTIFICATE:
                    res.status(400).send(
                        'JWS transaction has an invalid certificate',
                    )
                    break
                case VerificationStatus.VERIFICATION_FAILURE:
                    res.status(400).send('JWS transaction verification failed')
                    break
                case VerificationStatus.INVALID_APP_IDENTIFIER:
                    res.status(400).send(
                        'JWS transaction has an invalid app identifier',
                    )
                    break
                case VerificationStatus.INVALID_ENVIRONMENT:
                    res.status(400).send(
                        'JWS transaction has an invalid environment',
                    )
                    break
                case VerificationStatus.INVALID_CHAIN_LENGTH:
                    res.status(400).send(
                        'JWS transaction has an invalid chain length',
                    )
                    break
                default:
                    res.status(400).send('JWS transaction verification failed')
            }
        }
    })
}
