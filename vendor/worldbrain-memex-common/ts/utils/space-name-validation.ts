export const NON_UNIQ_SPACE_NAME_ERR_MSG = 'Space name already taken.'
export const EMPTY_SPACE_NAME_ERR_MSG = 'Space name cannot be empty'
export const BAD_CHAR_SPACE_NAME_ERR_MSG =
    'Space name cannot contain any of the characters: [] () {}'

/**
 * Used to test existence of any of the characters: [] () {}
 */
export const BAD_CHAR_SPACE_PATTERN = /(\[|\]|\(|\)|\{|\})/

type SpaceNameValidator = (
    name: string,
    otherSpaces: Array<{ id: number | string; name: string }>,
    args?: { listIdToSkip?: number | string },
) => { valid: true } | { valid: false; reason: string }

export const isSpaceNameUnique: SpaceNameValidator = (
    name,
    otherSpaces,
    args = {},
) => ({
    reason: NON_UNIQ_SPACE_NAME_ERR_MSG,
    valid: otherSpaces.reduce((acc, list) => {
        if (args?.listIdToSkip === list.id) {
            return acc
        }

        return acc && list.name !== name
    }, true),
})

export const validateSpaceName: SpaceNameValidator = (
    name,
    otherSpaces,
    args = {},
) => {
    const trimmedName = name.trim()

    if (!trimmedName.length) {
        return { valid: false, reason: EMPTY_SPACE_NAME_ERR_MSG }
    }
    if (BAD_CHAR_SPACE_PATTERN.test(trimmedName)) {
        return { valid: false, reason: BAD_CHAR_SPACE_NAME_ERR_MSG }
    }

    return { valid: true, reason: 'valid' }
}
