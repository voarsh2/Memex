import type { AutoPk } from '../storage/types'

const INT_REGEX = /^\d+$/
export function maybeInt(id: AutoPk) {
    const _id = id.toString()
    const isInt = INT_REGEX.test(_id)
    return isInt ? parseInt(_id) : id
}
