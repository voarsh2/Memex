"use strict";
var __extends = (this && this.__extends) || (function () {
    var extendStatics = function (d, b) {
        extendStatics = Object.setPrototypeOf ||
            ({ __proto__: [] } instanceof Array && function (d, b) { d.__proto__ = b; }) ||
            function (d, b) { for (var p in b) if (b.hasOwnProperty(p)) d[p] = b[p]; };
        return extendStatics(d, b);
    };
    return function (d, b) {
        extendStatics(d, b);
        function __() { this.constructor = d; }
        d.prototype = b === null ? Object.create(b) : (__.prototype = b.prototype, new __());
    };
})();
var __assign = (this && this.__assign) || function () {
    __assign = Object.assign || function(t) {
        for (var s, i = 1, n = arguments.length; i < n; i++) {
            s = arguments[i];
            for (var p in s) if (Object.prototype.hasOwnProperty.call(s, p))
                t[p] = s[p];
        }
        return t;
    };
    return __assign.apply(this, arguments);
};
Object.defineProperty(exports, "__esModule", { value: true });
var __1 = require("../../");
var SharedListOpenness;
(function (SharedListOpenness) {
    SharedListOpenness[SharedListOpenness["PRIVATE"] = 0] = "PRIVATE";
    SharedListOpenness[SharedListOpenness["INVITE_ONLY"] = 1] = "INVITE_ONLY";
    SharedListOpenness[SharedListOpenness["AUTHENTICATED"] = 2] = "AUTHENTICATED";
    SharedListOpenness[SharedListOpenness["EVERYONE"] = 3] = "EVERYONE";
})(SharedListOpenness || (SharedListOpenness = {}));
var SharedListRole;
(function (SharedListRole) {
    SharedListRole[SharedListRole["NONE"] = 0] = "NONE";
    SharedListRole[SharedListRole["COMMENTOR"] = 5] = "COMMENTOR";
    SharedListRole[SharedListRole["SUGGESTOR"] = 10] = "SUGGESTOR";
    SharedListRole[SharedListRole["CONTRIBUTOR"] = 15] = "CONTRIBUTOR";
    SharedListRole[SharedListRole["EDITOR"] = 20] = "EDITOR";
    SharedListRole[SharedListRole["ADMIN"] = 25] = "ADMIN";
})(SharedListRole || (SharedListRole = {}));
var commonListEntryFields = {
    createdWhen: { type: 'timestamp' },
    label: { type: 'string' },
};
var getSharedListRoleRule = function (options) { return ({
    placeholder: options.placeholder, operation: 'findObject', collection: 'sharedListRole',
    where: { user: '$context.user.id', list: '$value.id' }
}); };
var getSharedListRule = function (options) { return ({
    placeholder: options.placeholder, operation: 'findObject', collection: 'sharedList',
    where: { id: '$value.list' }
}); };
var SharedListStorage = (function (_super) {
    __extends(SharedListStorage, _super);
    function SharedListStorage() {
        var _this = _super !== null && _super.apply(this, arguments) || this;
        _this.getConfig = function () { return ({
            collections: {
                user: {
                    version: new Date('2019-02-05'),
                    fields: {
                        displayName: { type: 'string' },
                    },
                },
                sharedList: {
                    version: new Date('2019-02-05'),
                    fields: {
                        title: { type: 'string' },
                        createdWhen: { type: 'timestamp' },
                        updatedWhen: { type: 'timestamp' },
                        readOpenness: { type: 'int' },
                        submissionOpenness: { type: 'int' },
                    },
                    relationships: [
                        { alias: 'creator', childOf: 'user' }
                    ]
                },
                sharedSubList: {
                    version: new Date('2019-02-05'),
                    fields: {},
                    relationships: [
                        { alias: 'parent', childOf: 'sharedList' },
                        { alias: 'child', childOf: 'sharedList' },
                    ]
                },
                sharedListRole: {
                    version: new Date('2019-02-05'),
                    fields: {
                        type: { type: 'int' },
                    },
                    relationships: [
                        { connects: ['user', 'sharedList'] }
                    ],
                    groupBy: [{ key: 'sharedList', subcollectionName: 'users' }],
                    pkIndex: 'user'
                },
                sharedListEntry: {
                    version: new Date('2019-02-05'),
                    fields: __assign({ updatedWhen: { type: 'timestamp' } }, commonListEntryFields),
                    relationships: [
                        { alias: 'list', childOf: 'sharedList' },
                        { alias: 'creator', childOf: 'user' },
                    ],
                    groupBy: [{ key: 'list', subcollectionName: 'entries' }],
                },
                sharedListSubmission: {
                    version: new Date('2019-02-05'),
                    fields: __assign({}, commonListEntryFields),
                    relationships: [
                        { alias: 'creator', childOf: 'user' },
                        { alias: 'list', childOf: 'sharedList' },
                    ]
                },
            },
            operations: {},
            accessRules: {
                ownership: {},
                permissions: {
                    sharedList: {
                        create: {
                            rule: {
                                eq: ['$value.creator', '$context.user.id']
                            },
                        },
                        read: {
                            prepare: [
                                getSharedListRoleRule({ placeholder: 'userRole' })
                            ],
                            rule: { or: [
                                    { and: [
                                            { eq: ['$value.readOpenness', SharedListOpenness.PRIVATE] },
                                            { gt: ['$userRole.type', SharedListRole.NONE] }
                                        ] },
                                    { and: [
                                            { eq: ['$value.readOpenness', SharedListOpenness.AUTHENTICATED] },
                                            { ne: ['$user', null] }
                                        ] },
                                    { eq: ['$value.readOpenness', SharedListOpenness.EVERYONE] }
                                ] }
                        },
                        delete: {
                            prepare: [
                                getSharedListRoleRule({ placeholder: 'userRole' })
                            ],
                            rule: {
                                eq: ['$userRole.type', SharedListRole.ADMIN]
                            }
                        }
                    },
                    sharedListEntry: {
                        list: {
                            group: 'list',
                            prepare: [
                                getSharedListRule({ placeholder: 'list' }),
                                getSharedListRoleRule({ placeholder: 'userRole' }),
                            ],
                            rule: { or: [
                                    { eq: ['$list.readOpenness', SharedListOpenness.EVERYONE] },
                                    { gt: ['$role.type', SharedListRole.NONE] },
                                ] }
                        },
                        create: {
                            prepare: [
                                getSharedListRoleRule({ placeholder: 'userRole' }),
                            ],
                            rule: { or: [
                                    { gt: ['$role.type', SharedListRole.CONTRIBUTOR] },
                                ] }
                        },
                        update: {
                            prepare: [
                                getSharedListRoleRule({ placeholder: 'userRole' }),
                            ],
                            rule: { or: [
                                    { gt: ['$role.type', SharedListRole.EDITOR] },
                                ] }
                        },
                        delete: {
                            prepare: [
                                getSharedListRoleRule({ placeholder: 'userRole' })
                            ],
                            rule: {
                                eq: ['$userRole.type', SharedListRole.ADMIN]
                            }
                        },
                    },
                    sharedListRole: {
                        create: {
                            prepare: [
                                getSharedListRoleRule({ placeholder: 'userRole' }),
                                getSharedListRule({ placeholder: 'list' }),
                            ],
                            rule: { or: [
                                    { eq: ['$list.creator', '$context.user.id'] },
                                    { eq: ['$userRole.type', SharedListRole.ADMIN] },
                                ] }
                        },
                    }
                },
            }
        }); };
        return _this;
    }
    return SharedListStorage;
}(__1.StorageModule));
exports.SharedListStorage = SharedListStorage;
//# sourceMappingURL=sharing.tests.js.map