export function validMessage(messageObj: any) {
    return (
        messageObj &&
        typeof messageObj === 'object' &&
        typeof messageObj.message === 'string' &&
        (!messageObj.payload || typeof messageObj.payload === 'string')
    )
}

export enum ExtMessage {
    EXT_IS_READY = 'EXT_IS_READY',
    EXT_IS_READY_RESPONSE = 'EXT_IS_READY_RESPONSE',
    EXT_IS_LOGGED_IN = 'EXT_IS_LOGGED_IN',
    TRIGGER_ONBOARDING = 'TRIGGER_ONBOARDING',
    LOGGED_IN = 'LOGGED_IN',
    TOKEN_REQUEST = 'TOKEN_REQUEST',
    TOKEN = 'TOKEN',
    URL_TO_OPEN = 'URL_TO_OPEN',
}

// We add a little security-by-obscurity via always encoding our message content with base64

export function unpackMessage(messageObj: any) {
    return {
        message: atob(messageObj.message) as ExtMessage,
        payload: messageObj.payload ? atob(messageObj.payload) : null,
    }
}

export function packMessage(message: ExtMessage, payload?: string) {
    return {
        message: btoa(message),
        payload: payload ? btoa(payload) : null,
    }
}

export function validGeneratedLoginToken(loginToken: any) {
    return loginToken && typeof loginToken === 'string'
}

export function logPackedMessage(
    msg: ReturnType<typeof packMessage>,
    comment?: string,
    shouldLog: boolean = false,
) {
    if (shouldLog) {
        if (comment) {
            comment += ': '
        } else {
            comment = ''
        }
        console.log(comment + unpackMessage(msg).message)
    }
}

export function logUnpackedMessage(
    msg: ReturnType<typeof unpackMessage>,
    comment?: string,
    shouldLog: boolean = false,
) {
    if (shouldLog) {
        if (comment) {
            comment += ': '
        } else {
            comment = ''
        }
        console.log(comment + msg.message)
    }
}
