import type {
    RulePreparation,
    PermissionRule,
    AccessRules,
} from '@worldbrain/storex-pattern-modules/ts'
import { SharedListRoleID } from '../types'

function listCreatorRule(listIdAccess: string): PermissionRule {
    return {
        prepare: [findListPreparation(listIdAccess)],
        rule: { eq: ['$list.creator', '$context.userId'] },
    }
}

function listCreatorOrRoleRule(
    listIdAccess: string,
    minimalRole: SharedListRoleID,
): PermissionRule {
    return {
        prepare: [
            findListPreparation(listIdAccess),
            findRolePreparation({
                sharedList: listIdAccess,
                user: '$context.userId',
            }),
        ],
        rule: {
            or: [
                { eq: ['$list.platform', 'bsky'] }, // NOTE: bsky lists are currently a free-for-all
                { eq: ['$list.creator', '$value.creator'] },
                {
                    and: [
                        { exists: '$role' },
                        { ge: ['$role.roleID', minimalRole] },
                    ],
                },
            ],
        },
    }
}

function privateListAccessRule(
    listIdAccess: string,
    minimalRole: SharedListRoleID,
): PermissionRule {
    return {
        prepare: [
            findListPreparation(listIdAccess),
            findRolePreparation({
                sharedList: listIdAccess,
                user: '$context.userId',
            }),
        ],
        rule: {
            or: [
                { ne: ['$list.private', true] },
                { eq: ['$list.creator', '$value.creator'] },
                {
                    and: [
                        { exists: '$role' },
                        { ge: ['$role.roleID', minimalRole] },
                    ],
                },
            ],
        },
    }
}

function findListPreparation(listIdAccess: string): RulePreparation {
    return {
        placeholder: 'list',
        operation: 'findObject',
        collection: 'sharedList',
        where: {
            id: listIdAccess,
        },
    }
}

function findRolePreparation(params: {
    sharedList: string
    user: string
}): RulePreparation {
    return {
        placeholder: 'role',
        operation: 'findObject',
        collection: 'sharedListRole',
        where: {
            sharedList: params.sharedList,
            user: params.user,
        },
    }
}

export const CONTENT_SHARING_STORAGE_ACCESS_RULES: AccessRules = {
    ownership: {
        sharedList: {
            field: 'creator',
            access: ['create', 'update', 'delete'],
        },
        sharedListCreatorInfo: {
            field: 'creator',
            access: ['create', 'update', 'delete'],
        },
        sharedContentFingerprint: {
            field: 'creator',
            access: ['create', 'update', 'delete'],
        },
        sharedContentLocator: {
            field: 'creator',
            access: ['create', 'update', 'delete'],
        },
        sharedListEntry: {
            field: 'creator',
            access: ['create', 'update', 'delete'],
        },
        sharedPageInfo: {
            field: 'creator',
            access: ['create', 'update', 'delete'],
        },
        sharedAnnotation: {
            field: 'creator',
            access: ['create', 'update', 'delete'],
        },
        sharedAnnotationListEntry: {
            field: 'creator',
            access: ['create', 'update', 'delete'],
        },
    },
    permissions: {
        sharedList: { read: { rule: true } },
        sharedListCreatorInfo: { read: { rule: true } },
        sharedContentFingerprint: {
            read: privateListAccessRule(
                '$value.sharedList',
                SharedListRoleID.AddOnly,
            ),
            create: listCreatorOrRoleRule(
                '$value.sharedList',
                SharedListRoleID.AddOnly,
            ),
            update: listCreatorOrRoleRule(
                '$value.sharedList',
                SharedListRoleID.AddOnly,
            ),
            delete: listCreatorOrRoleRule(
                '$value.sharedList',
                SharedListRoleID.AddOnly,
            ),
        },
        sharedContentLocator: {
            read: privateListAccessRule(
                '$value.sharedList',
                SharedListRoleID.AddOnly,
            ),
            create: listCreatorOrRoleRule(
                '$value.sharedList',
                SharedListRoleID.AddOnly,
            ),
            update: listCreatorOrRoleRule(
                '$value.sharedList',
                SharedListRoleID.AddOnly,
            ),
            delete: listCreatorOrRoleRule(
                '$value.sharedList',
                SharedListRoleID.AddOnly,
            ),
        },
        sharedListEntry: {
            read: privateListAccessRule(
                '$value.sharedList',
                SharedListRoleID.AddOnly,
            ),
            create: listCreatorOrRoleRule(
                '$value.sharedList',
                SharedListRoleID.AddOnly,
            ),
            update: listCreatorOrRoleRule(
                '$value.sharedList',
                SharedListRoleID.AddOnly,
            ),
            delete: listCreatorOrRoleRule(
                '$value.sharedList',
                SharedListRoleID.AddOnly,
            ),
        },
        sharedListKey: {
            list: listCreatorRule('$groupKeys.sharedList'),
            read: listCreatorRule('$groupKeys.sharedList'),
            create: listCreatorRule('$groupKeys.sharedList'),
            update: listCreatorRule('$groupKeys.sharedList'),
            delete: listCreatorRule('$groupKeys.sharedList'),
        },
        sharedListRole: {
            read: { rule: true },
            create: listCreatorRule('$groupKeys.sharedList'),
        },
        sharedListRoleByUser: {
            read: { rule: true },
            create: listCreatorRule('$newValue.sharedList'),
        },
        sharedPageInfo: { read: { rule: true } },
        sharedAnnotation: { read: { rule: true } },
        sharedAnnotationListEntry: {
            read: privateListAccessRule(
                '$value.sharedList',
                SharedListRoleID.AddOnly,
            ),
            create: listCreatorOrRoleRule(
                '$value.sharedList',
                SharedListRoleID.AddOnly,
            ),
            update: listCreatorOrRoleRule(
                '$value.sharedList',
                SharedListRoleID.AddOnly,
            ),
            delete: listCreatorOrRoleRule(
                '$value.sharedList',
                SharedListRoleID.AddOnly,
            ),
        },
    },
}
