/** Serves as a base class for all custom errors. */
export abstract class CustomError extends Error {
    constructor(message: string) {
        super(message)
        this.name = this.constructor.name
        Error.captureStackTrace(this, this.constructor)
    }
}
