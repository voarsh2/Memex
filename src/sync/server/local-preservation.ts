export interface LostFile {
    assetId: string
    error: string
}

export interface LocalPreservationResult {
    /** Still only on the server: the account must not be deleted yet */
    failures: LostFile[]
    /** Already gone from the server, so there is nothing left to keep */
    unavailable: LostFile[]
}

export const lostFile = (assetId: string, err: unknown): LostFile => ({
    assetId,
    error: err instanceof Error ? err.message : String(err),
})
