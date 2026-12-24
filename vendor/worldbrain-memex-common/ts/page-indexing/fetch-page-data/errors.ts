export class FetchPageDataError extends Error {
    constructor(msg: string, private type: 'permanent' | 'temporary') {
        super(msg)
        Object.setPrototypeOf(this, new.target.prototype)
    }

    get isTempFailure(): boolean {
        return this.type === 'temporary'
    }
}

export function handleResponseErrorStatus(status: number): void {
    switch (status) {
        case 429:
            throw new FetchPageDataError(
                'Too many requests to server',
                'temporary',
            )
        case 500:
        case 503:
        case 504:
            throw new FetchPageDataError(
                status + ' ' + 'Server currently unavailable',
                'temporary',
            )
        default:
            throw new FetchPageDataError(
                status + ' ' + 'Data fetch failed',
                'permanent',
            )
    }
}
