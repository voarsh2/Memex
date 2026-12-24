import { SharedListRoleID } from '../../types'

export const sharedListRoleIDToString = (roleID: SharedListRoleID): string => {
    if (roleID === SharedListRoleID.Commenter) {
        return 'Read & Reply'
    }
    if (roleID === SharedListRoleID.ReadWrite) {
        return 'Contribute & Reply'
    }
    if (roleID === SharedListRoleID.Owner) {
        return 'Owner'
    }
    if (roleID === SharedListRoleID.Admin) {
        return 'Admin'
    }
    return ''
}
