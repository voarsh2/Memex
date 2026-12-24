import { DID_PLC_DIRECTORY_URL } from '../constants'

export interface DIDDocument {
    service: Array<{
        id: string
        type: string
        serviceEndpoint: string
    }>
}

// Note that this doesn't currently work as expected. The `iss` issuer received by the redirect handler
// is not the same as the PDS service found from this DID document.
//
// I think it's to do with the distributed way bsky works. The `iss` is generally bsky's own domain,
// but the PDS service in the DID document can be a range of different providers.
export async function verifyDIDConsistentWithAuthIssuer(
    did: string,
    iss: string,
): Promise<void> {
    let didDocumentResponse = await fetch(`${DID_PLC_DIRECTORY_URL}/${did}`)
    if (!didDocumentResponse.ok) {
        throw new Error('Failed to fetch DID document')
    }

    let didDocument = (await didDocumentResponse.json()) as DIDDocument
    let pdsService = didDocument.service.find(
        (service) => service.type === 'AtprotoPersonalDataServer',
    )
    if (!pdsService) {
        throw new Error('No PDS service found in DID document')
    }

    let decodedIss = decodeURIComponent(iss)
    if (pdsService.serviceEndpoint !== decodedIss) {
        throw new Error('DID document does not match auth issuer')
    }
}
