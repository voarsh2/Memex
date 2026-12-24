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
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __generator = (this && this.__generator) || function (thisArg, body) {
    var _ = { label: 0, sent: function() { if (t[0] & 1) throw t[1]; return t[1]; }, trys: [], ops: [] }, f, y, t, g;
    return g = { next: verb(0), "throw": verb(1), "return": verb(2) }, typeof Symbol === "function" && (g[Symbol.iterator] = function() { return this; }), g;
    function verb(n) { return function (v) { return step([n, v]); }; }
    function step(op) {
        if (f) throw new TypeError("Generator is already executing.");
        while (_) try {
            if (f = 1, y && (t = op[0] & 2 ? y["return"] : op[0] ? y["throw"] || ((t = y["return"]) && t.call(y), 0) : y.next) && !(t = t.call(y, op[1])).done) return t;
            if (y = 0, t) op = [op[0] & 2, t.value];
            switch (op[0]) {
                case 0: case 1: t = op; break;
                case 4: _.label++; return { value: op[1], done: false };
                case 5: _.label++; y = op[1]; op = [0]; continue;
                case 7: op = _.ops.pop(); _.trys.pop(); continue;
                default:
                    if (!(t = _.trys, t = t.length > 0 && t[t.length - 1]) && (op[0] === 6 || op[0] === 2)) { _ = 0; continue; }
                    if (op[0] === 3 && (!t || (op[1] > t[0] && op[1] < t[3]))) { _.label = op[1]; break; }
                    if (op[0] === 6 && _.label < t[1]) { _.label = t[1]; t = op; break; }
                    if (t && _.label < t[2]) { _.label = t[2]; _.ops.push(op); break; }
                    if (t[2]) _.ops.pop();
                    _.trys.pop(); continue;
            }
            op = body.call(thisArg, _);
        } catch (e) { op = [6, e]; y = 0; } finally { f = t = 0; }
        if (op[0] & 5) throw op[1]; return { value: op[0] ? op[1] : void 0, done: true };
    }
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
var expect_1 = __importDefault(require("expect"));
var _1 = __importDefault(require("."));
var fields_1 = require("./fields");
var types_1 = require("./fields/types");
function makeTestFactory(backendCreator) {
    function factory(description, testOrOptions, maybeTest) {
        var test = typeof testOrOptions !== 'function' ? maybeTest : testOrOptions;
        var options = typeof testOrOptions !== 'function' ? testOrOptions : {};
        it(description, test && (function () {
            return __awaiter(this, void 0, void 0, function () {
                var context, backend, testContext;
                return __generator(this, function (_a) {
                    switch (_a.label) {
                        case 0:
                            context = {};
                            return [4, backendCreator(context)];
                        case 1:
                            backend = _a.sent();
                            return [4, skipIfNotSupported({ backend: backend, shouldSupport: options.shouldSupport, testContext: this })];
                        case 2:
                            _a.sent();
                            testContext = this;
                            _a.label = 3;
                        case 3:
                            _a.trys.push([3, , 5, 8]);
                            return [4, test.call(testContext, { backend: backend })];
                        case 4:
                            _a.sent();
                            return [3, 8];
                        case 5:
                            if (!context.cleanupFunction) return [3, 7];
                            return [4, context.cleanupFunction()];
                        case 6:
                            _a.sent();
                            _a.label = 7;
                        case 7: return [7];
                        case 8: return [2];
                    }
                });
            });
        }));
    }
    return factory;
}
function createTestStorageManager(backend) {
    return __awaiter(this, void 0, void 0, function () {
        var storageManager;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    storageManager = new _1.default({ backend: backend });
                    storageManager.registry.registerCollections({
                        user: {
                            version: new Date(2018, 7, 31),
                            fields: {
                                identifier: { type: 'string' },
                                passwordHash: { type: 'string', optional: true },
                                isActive: { type: 'boolean' },
                            },
                            indices: [
                                { field: 'identifier' },
                            ]
                        },
                        userEmail: {
                            version: new Date(2018, 7, 31),
                            fields: {
                                email: { type: 'string' },
                                isVerified: { type: 'boolean' },
                                isPrimary: { type: 'boolean' },
                            },
                            relationships: [
                                { childOf: 'user', reverseAlias: 'emails' }
                            ],
                            indices: [
                                { field: [{ relationship: 'user' }, 'email'], unique: true }
                            ]
                        },
                        userEmailVerificationCode: {
                            version: new Date(2018, 7, 31),
                            fields: {
                                code: { type: 'string' },
                                expiry: { type: 'datetime', optional: true }
                            },
                            relationships: [
                                { singleChildOf: 'userEmail', reverseAlias: 'verificationCode' }
                            ],
                            indices: [
                                { field: 'code', unique: true }
                            ]
                        },
                        newsletter: {
                            version: new Date(2018, 7, 31),
                            fields: {
                                name: { type: 'string' }
                            },
                            indices: []
                        },
                        newsletterSubscription: {
                            version: new Date(2018, 7, 31),
                            fields: {},
                            relationships: [
                                { connects: ['user', 'newsletter'] }
                            ],
                            indices: []
                        }
                    });
                    return [4, storageManager.finishInitialization()];
                case 1:
                    _a.sent();
                    return [2, storageManager];
            }
        });
    });
}
exports.createTestStorageManager = createTestStorageManager;
function generateTestObject(_a) {
    var _b = _a.email, email = _b === void 0 ? 'blub@bla.com' : _b, _c = _a.passwordHash, passwordHash = _c === void 0 ? 'hashed!' : _c, expires = _a.expires;
    return {
        identifier: "email:" + email,
        passwordHash: passwordHash,
        isActive: false,
        emails: [
            {
                email: email,
                isVerified: false,
                isPrimary: true,
                verificationCode: {
                    code: 'bla',
                    expires: expires
                }
            }
        ]
    };
}
exports.generateTestObject = generateTestObject;
function skipIfNotSupported(options) {
    return __awaiter(this, void 0, void 0, function () {
        var _i, _a, feature;
        return __generator(this, function (_b) {
            for (_i = 0, _a = options.shouldSupport || []; _i < _a.length; _i++) {
                feature = _a[_i];
                if (!options.backend.supports(feature)) {
                    options.testContext.skip();
                }
            }
            return [2];
        });
    });
}
function testStorageBackend(backendCreator, _a) {
    var fullTextSearch = (_a === void 0 ? {} : _a).fullTextSearch;
    describe('Setup', function () {
        testStorageBackendSetup(backendCreator);
    });
    describe('Individual operations', function () {
        testStorageBackendOperations(backendCreator);
    });
    if (fullTextSearch) {
        describe('Full text search', function () {
            testStorageBackendFullTextSearch(backendCreator);
        });
    }
}
exports.testStorageBackend = testStorageBackend;
function testStorageBackendSetup(backendCreator) {
    var _this = this;
    var it = makeTestFactory(backendCreator);
    it('should throw no errors trying to set up a collection with indexed fields', function (context) { return __awaiter(_this, void 0, void 0, function () {
        var storageManager;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    storageManager = new _1.default({ backend: context.backend });
                    storageManager.registry.registerCollections({
                        pages: {
                            version: new Date(2018, 9, 13),
                            fields: {
                                url: { type: 'string' },
                                text: { type: 'text' },
                            },
                            indices: [{ field: 'text' }]
                        }
                    });
                    return [4, storageManager.finishInitialization()];
                case 1:
                    _a.sent();
                    return [4, storageManager.backend.migrate()];
                case 2:
                    _a.sent();
                    return [2];
            }
        });
    }); });
    it('should throw no errors trying to set up a collection with indexed childOf relations', function (context) { return __awaiter(_this, void 0, void 0, function () {
        var storageManager;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    storageManager = new _1.default({ backend: context.backend });
                    storageManager.registry.registerCollections({
                        page: {
                            version: new Date(2018, 9, 13),
                            fields: {
                                text: { type: 'text' },
                            },
                        },
                        note: {
                            version: new Date(2018, 9, 13),
                            fields: {},
                            relationships: [
                                { childOf: 'page' }
                            ],
                            indices: [
                                { field: { relationship: 'page' } }
                            ]
                        }
                    });
                    return [4, storageManager.finishInitialization()];
                case 1:
                    _a.sent();
                    return [4, storageManager.backend.migrate()];
                case 2:
                    _a.sent();
                    return [2];
            }
        });
    }); });
    it('should throw no errors trying to set up a collection with indexed childOf relations with custom aliases', function (context) { return __awaiter(_this, void 0, void 0, function () {
        var storageManager;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    storageManager = new _1.default({ backend: context.backend });
                    storageManager.registry.registerCollections({
                        page: {
                            version: new Date(2018, 9, 13),
                            fields: {
                                text: { type: 'text' },
                            },
                        },
                        note: {
                            version: new Date(2018, 9, 13),
                            fields: {},
                            relationships: [
                                { childOf: 'page', alias: 'thePage' }
                            ],
                            indices: [
                                { field: { relationship: 'thePage' } }
                            ]
                        }
                    });
                    return [4, storageManager.finishInitialization()];
                case 1:
                    _a.sent();
                    return [4, storageManager.backend.migrate()];
                case 2:
                    _a.sent();
                    return [2];
            }
        });
    }); });
    it('should throw no errors trying to set up a collection with indexed childOf relations with custom aliases and fieldNames', function (context) { return __awaiter(_this, void 0, void 0, function () {
        var storageManager;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    storageManager = new _1.default({ backend: context.backend });
                    storageManager.registry.registerCollections({
                        page: {
                            version: new Date(2018, 9, 13),
                            fields: {
                                text: { type: 'text' },
                            },
                        },
                        note: {
                            version: new Date(2018, 9, 13),
                            fields: {},
                            relationships: [
                                { childOf: 'page', alias: 'thePage', fieldName: 'thePageField' }
                            ],
                            indices: [
                                { field: { relationship: 'thePage' } }
                            ]
                        }
                    });
                    return [4, storageManager.finishInitialization()];
                case 1:
                    _a.sent();
                    return [4, storageManager.backend.migrate()];
                case 2:
                    _a.sent();
                    return [2];
            }
        });
    }); });
    it('should throw no errors trying to set up a collection with indexed singleChildOf relations', function (context) { return __awaiter(_this, void 0, void 0, function () {
        var storageManager;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    storageManager = new _1.default({ backend: context.backend });
                    storageManager.registry.registerCollections({
                        page: {
                            version: new Date(2018, 9, 13),
                            fields: {
                                text: { type: 'text' },
                            },
                        },
                        note: {
                            version: new Date(2018, 9, 13),
                            fields: {},
                            relationships: [
                                { childOf: 'page' }
                            ],
                            indices: [
                                { field: { relationship: 'page' } }
                            ]
                        }
                    });
                    return [4, storageManager.finishInitialization()];
                case 1:
                    _a.sent();
                    return [4, storageManager.backend.migrate()];
                case 2:
                    _a.sent();
                    return [2];
            }
        });
    }); });
    it('should throw no errors trying to set up a collection with indexed singleChildOf relations with custom aliases', function (context) { return __awaiter(_this, void 0, void 0, function () {
        var storageManager;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    storageManager = new _1.default({ backend: context.backend });
                    storageManager.registry.registerCollections({
                        page: {
                            version: new Date(2018, 9, 13),
                            fields: {
                                text: { type: 'text' },
                            },
                        },
                        note: {
                            version: new Date(2018, 9, 13),
                            fields: {},
                            relationships: [
                                { childOf: 'page', alias: 'thePage' }
                            ],
                            indices: [
                                { field: { relationship: 'thePage' } }
                            ]
                        }
                    });
                    return [4, storageManager.finishInitialization()];
                case 1:
                    _a.sent();
                    return [4, storageManager.backend.migrate()];
                case 2:
                    _a.sent();
                    return [2];
            }
        });
    }); });
    it('should throw no errors trying to set up a collection with indexed singleChildOf relations with custom aliases and fieldNames', function (context) { return __awaiter(_this, void 0, void 0, function () {
        var storageManager;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    storageManager = new _1.default({ backend: context.backend });
                    storageManager.registry.registerCollections({
                        page: {
                            version: new Date(2018, 9, 13),
                            fields: {
                                text: { type: 'text' },
                            },
                        },
                        note: {
                            version: new Date(2018, 9, 13),
                            fields: {},
                            relationships: [
                                { childOf: 'page', alias: 'thePage', fieldName: 'thePageField' }
                            ],
                            indices: [
                                { field: { relationship: 'thePage' } }
                            ]
                        }
                    });
                    return [4, storageManager.finishInitialization()];
                case 1:
                    _a.sent();
                    return [4, storageManager.backend.migrate()];
                case 2:
                    _a.sent();
                    return [2];
            }
        });
    }); });
}
exports.testStorageBackendSetup = testStorageBackendSetup;
function testStorageBackendFullTextSearch(backendCreator) {
    var it = makeTestFactory(backendCreator);
    var createTestStorageManager = function (options) {
        return __awaiter(this, void 0, void 0, function () {
            var storageManager;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0:
                        storageManager = new _1.default({ backend: options.context.backend });
                        storageManager.registry.registerCollections({
                            pages: {
                                version: new Date(2018, 9, 13),
                                fields: {
                                    url: { type: 'string' },
                                    text: { type: 'text' },
                                },
                                indices: [{ field: 'text' }]
                            }
                        });
                        return [4, storageManager.finishInitialization()];
                    case 1:
                        _a.sent();
                        return [4, storageManager.backend.migrate()];
                    case 2:
                        _a.sent();
                        return [2, storageManager];
                }
            });
        });
    };
    it('should do full-text search of whole words', function (context) {
        return __awaiter(this, void 0, void 0, function () {
            var storageManager, results;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0:
                        if (!context.backend.supports('fullTextSearch')) {
                            this.skip();
                        }
                        return [4, createTestStorageManager({ context: context })];
                    case 1:
                        storageManager = _a.sent();
                        return [4, storageManager.collection('pages').createObject({
                                url: 'https://www.test.com/',
                                text: 'testing this stuff is not always easy'
                            })];
                    case 2:
                        _a.sent();
                        return [4, storageManager.collection('pages').findObjects({ text: ['easy'] })];
                    case 3:
                        results = _a.sent();
                        expect_1.default(results).toMatchObject([
                            {
                                url: 'https://www.test.com/',
                                text: 'testing this stuff is not always easy',
                            }
                        ]);
                        return [2];
                }
            });
        });
    });
}
exports.testStorageBackendFullTextSearch = testStorageBackendFullTextSearch;
function testStorageBackendOperations(backendCreator) {
    var _this = this;
    var it = makeTestFactory(backendCreator);
    function setupUserAdminTest(options) {
        return __awaiter(this, void 0, void 0, function () {
            var storageManager;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0: return [4, createTestStorageManager(options.context.backend)];
                    case 1:
                        storageManager = _a.sent();
                        return [4, storageManager.backend.migrate()];
                    case 2:
                        _a.sent();
                        return [2, { backend: options.context.backend, storageManager: storageManager }];
                }
            });
        });
    }
    function setupChildOfTest(options) {
        return __awaiter(this, void 0, void 0, function () {
            var relationshipOptions, relationshipType, storageManager;
            var _a;
            return __generator(this, function (_b) {
                switch (_b.label) {
                    case 0:
                        relationshipOptions = options.relationshipOptions || {};
                        relationshipType = options.relationshipType || 'childOf';
                        storageManager = new _1.default({ backend: options.backend });
                        storageManager.registry.registerCollections({
                            user: {
                                version: new Date(2019, 1, 1),
                                fields: options.userFields || {
                                    displayName: { type: 'string' }
                                }
                            },
                            email: {
                                version: new Date(2019, 1, 1),
                                fields: options.emailFields || {
                                    address: { type: 'string' }
                                },
                                relationships: [
                                    __assign((_a = {}, _a[relationshipType] = 'user', _a), relationshipOptions)
                                ]
                            }
                        });
                        return [4, storageManager.finishInitialization()];
                    case 1:
                        _b.sent();
                        return [4, storageManager.backend.migrate()];
                    case 2:
                        _b.sent();
                        return [2, { storageManager: storageManager }];
                }
            });
        });
    }
    function setupSimpleTest(options) {
        return __awaiter(this, void 0, void 0, function () {
            var storageManager;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0: return [4, skipIfNotSupported(__assign({ backend: options.context.backend }, options))];
                    case 1:
                        _a.sent();
                        storageManager = new _1.default({ backend: options.context.backend, fieldTypes: options.fieldTypes });
                        storageManager.registry.registerCollections({
                            object: {
                                version: new Date(2019, 1, 1),
                                fields: options.fields || {
                                    field: { type: options.fieldType }
                                }
                            },
                        });
                        return [4, storageManager.finishInitialization()];
                    case 2:
                        _a.sent();
                        return [4, storageManager.backend.migrate()];
                    case 3:
                        _a.sent();
                        return [2, { storageManager: storageManager }];
                }
            });
        });
    }
    describe('creating and finding', function () {
        it('should be able to create objects and find them again by pk', function (context) {
            return __awaiter(this, void 0, void 0, function () {
                var storageManager, object, foundObject, _a;
                return __generator(this, function (_b) {
                    switch (_b.label) {
                        case 0: return [4, setupUserAdminTest({ context: context })];
                        case 1:
                            storageManager = (_b.sent()).storageManager;
                            return [4, storageManager.collection('user').createObject({ identifier: 'email:joe@doe.com', isActive: true })];
                        case 2:
                            object = (_b.sent()).object;
                            expect_1.default(object.id).not.toBe(undefined);
                            return [4, storageManager.collection('user').findOneObject({ id: object.id })];
                        case 3:
                            foundObject = _b.sent();
                            expect_1.default(foundObject).toEqual({
                                id: object.id,
                                identifier: 'email:joe@doe.com', isActive: true,
                                passwordHash: null,
                            });
                            _a = expect_1.default;
                            return [4, storageManager.collection('user').findOneObject({
                                    id: typeof object.id === 'string' ? object.id + 'bla' : object.id + 1
                                })];
                        case 4:
                            _a.apply(void 0, [_b.sent()]).toEqual(null);
                            return [2];
                    }
                });
            });
        });
        it('should be able to create objects and find them again by string field', function (context) {
            return __awaiter(this, void 0, void 0, function () {
                var storageManager, object, foundObject, _a;
                return __generator(this, function (_b) {
                    switch (_b.label) {
                        case 0: return [4, setupUserAdminTest({ context: context })];
                        case 1:
                            storageManager = (_b.sent()).storageManager;
                            return [4, storageManager.collection('user').createObject({ identifier: 'email:joe@doe.com', isActive: true })];
                        case 2:
                            object = (_b.sent()).object;
                            expect_1.default(object.id).not.toBe(undefined);
                            return [4, storageManager.collection('user').findOneObject({ identifier: 'email:joe@doe.com' })];
                        case 3:
                            foundObject = _b.sent();
                            expect_1.default(foundObject).toEqual({
                                id: object.id,
                                identifier: 'email:joe@doe.com', isActive: true,
                                passwordHash: null,
                            });
                            _a = expect_1.default;
                            return [4, storageManager.collection('user').findOneObject({ identifier: 'email:bla!!!' })];
                        case 4:
                            _a.apply(void 0, [_b.sent()]).toEqual(null);
                            return [2];
                    }
                });
            });
        });
        it('should be able to create objects and find them again by boolean field', function (context) {
            return __awaiter(this, void 0, void 0, function () {
                var storageManager, object, foundObject, _a;
                return __generator(this, function (_b) {
                    switch (_b.label) {
                        case 0: return [4, setupUserAdminTest({ context: context })];
                        case 1:
                            storageManager = (_b.sent()).storageManager;
                            return [4, storageManager.collection('user').createObject({ identifier: 'email:joe@doe.com', isActive: true })];
                        case 2:
                            object = (_b.sent()).object;
                            expect_1.default(object.id).not.toBe(undefined);
                            return [4, storageManager.collection('user').findOneObject({ isActive: true })];
                        case 3:
                            foundObject = _b.sent();
                            expect_1.default(foundObject).toEqual({
                                id: object.id,
                                identifier: 'email:joe@doe.com', isActive: true,
                                passwordHash: null,
                            });
                            _a = expect_1.default;
                            return [4, storageManager.collection('user').findOneObject({ isActive: false })];
                        case 4:
                            _a.apply(void 0, [_b.sent()]).toBe(null);
                            return [2];
                    }
                });
            });
        });
        it('should be able to bulk create objects and find them again', { shouldSupport: ['rawCreateObjects'] }, function (context) {
            return __awaiter(this, void 0, void 0, function () {
                var storageManager, data, objects, foundObjects, _a;
                return __generator(this, function (_b) {
                    switch (_b.label) {
                        case 0: return [4, setupUserAdminTest({ context: context })];
                        case 1:
                            storageManager = (_b.sent()).storageManager;
                            data = [
                                { identifier: 'email:joe@doe.com', isActive: true, passwordHash: '123' },
                                { identifier: 'email:jane@doe.com', isActive: true, passwordHash: '456' },
                            ];
                            return [4, storageManager.operation('rawCreateObjects', 'user', data, { withNestedObjects: false })];
                        case 2:
                            objects = (_b.sent()).objects;
                            return [4, storageManager.collection('user').findObjects({ isActive: true })];
                        case 3:
                            foundObjects = _b.sent();
                            expect_1.default(foundObjects).toEqual(data.map(function (record, index) {
                                record['id'] = index + 1;
                                return record;
                            }));
                            _a = expect_1.default;
                            return [4, storageManager.collection('user').findOneObject({ isActive: false })];
                        case 4:
                            _a.apply(void 0, [_b.sent()]).toBe(null);
                            return [2];
                    }
                });
            });
        });
    });
    describe('optional fields', function () {
        it('should set fields to null when omitted during saving', function (context) {
            return __awaiter(this, void 0, void 0, function () {
                var storageManager, createdObject;
                return __generator(this, function (_a) {
                    switch (_a.label) {
                        case 0: return [4, setupSimpleTest({
                                context: context, fields: {
                                    test: { type: 'string', optional: true }
                                }
                            })];
                        case 1:
                            storageManager = (_a.sent()).storageManager;
                            return [4, storageManager.collection('object').createObject({})];
                        case 2:
                            createdObject = (_a.sent()).object;
                            expect_1.default(createdObject.id).not.toBe(undefined);
                            expect_1.default(createdObject).toEqual({
                                id: createdObject.id,
                                test: null,
                            });
                            return [2];
                    }
                });
            });
        });
        it('should set fields to null upon retrieval when omitted during saving', function (context) {
            return __awaiter(this, void 0, void 0, function () {
                var storageManager, createdObject, retrievedObject;
                return __generator(this, function (_a) {
                    switch (_a.label) {
                        case 0: return [4, setupSimpleTest({
                                context: context, fields: {
                                    test: { type: 'string', optional: true }
                                }
                            })];
                        case 1:
                            storageManager = (_a.sent()).storageManager;
                            return [4, storageManager.collection('object').createObject({})];
                        case 2:
                            createdObject = (_a.sent()).object;
                            return [4, storageManager.collection('object').findObject({ id: createdObject.id })];
                        case 3:
                            retrievedObject = _a.sent();
                            expect_1.default(retrievedObject).toEqual({
                                id: createdObject.id,
                                test: null,
                            });
                            return [2];
                    }
                });
            });
        });
    });
    describe('where clause operators', function () {
        function operatorTests(fieldType) {
            describe("field type: " + fieldType, function () {
                it('should be able to find by $lt operator', function (context) {
                    return __awaiter(this, void 0, void 0, function () {
                        var storageManager, results;
                        return __generator(this, function (_a) {
                            switch (_a.label) {
                                case 0: return [4, setupSimpleTest({
                                        context: context,
                                        fieldType: fieldType
                                    })];
                                case 1:
                                    storageManager = (_a.sent()).storageManager;
                                    return [4, storageManager.collection('object').createObject({ field: 1 })];
                                case 2:
                                    _a.sent();
                                    return [4, storageManager.collection('object').createObject({ field: 2 })];
                                case 3:
                                    _a.sent();
                                    return [4, storageManager.collection('object').createObject({ field: 3 })];
                                case 4:
                                    _a.sent();
                                    return [4, storageManager.collection('object').findObjects({ field: { $lt: 3 } })];
                                case 5:
                                    results = _a.sent();
                                    expect_1.default(results).toContainEqual(expect_1.default.objectContaining({ field: 1 }));
                                    expect_1.default(results).toContainEqual(expect_1.default.objectContaining({ field: 2 }));
                                    expect_1.default(results).not.toContainEqual(expect_1.default.objectContaining({ field: 3 }));
                                    return [2];
                            }
                        });
                    });
                });
                it('should be able to find by $lte operator', function (context) {
                    return __awaiter(this, void 0, void 0, function () {
                        var storageManager, results;
                        return __generator(this, function (_a) {
                            switch (_a.label) {
                                case 0: return [4, setupSimpleTest({
                                        context: context,
                                        fieldType: fieldType
                                    })];
                                case 1:
                                    storageManager = (_a.sent()).storageManager;
                                    return [4, storageManager.collection('object').createObject({ field: 1 })];
                                case 2:
                                    _a.sent();
                                    return [4, storageManager.collection('object').createObject({ field: 2 })];
                                case 3:
                                    _a.sent();
                                    return [4, storageManager.collection('object').createObject({ field: 3 })];
                                case 4:
                                    _a.sent();
                                    return [4, storageManager.collection('object').findObjects({ field: { $lte: 2 } })];
                                case 5:
                                    results = _a.sent();
                                    expect_1.default(results).toContainEqual(expect_1.default.objectContaining({ field: 1 }));
                                    expect_1.default(results).toContainEqual(expect_1.default.objectContaining({ field: 2 }));
                                    expect_1.default(results).not.toContainEqual(expect_1.default.objectContaining({ field: 3 }));
                                    return [2];
                            }
                        });
                    });
                });
                it('should be able to find by $gt operator', function (context) {
                    return __awaiter(this, void 0, void 0, function () {
                        var storageManager, results;
                        return __generator(this, function (_a) {
                            switch (_a.label) {
                                case 0: return [4, setupSimpleTest({
                                        context: context,
                                        fieldType: fieldType
                                    })];
                                case 1:
                                    storageManager = (_a.sent()).storageManager;
                                    return [4, storageManager.collection('object').createObject({ field: 1 })];
                                case 2:
                                    _a.sent();
                                    return [4, storageManager.collection('object').createObject({ field: 2 })];
                                case 3:
                                    _a.sent();
                                    return [4, storageManager.collection('object').createObject({ field: 3 })];
                                case 4:
                                    _a.sent();
                                    return [4, storageManager.collection('object').findObjects({ field: { $gt: 1 } })];
                                case 5:
                                    results = _a.sent();
                                    expect_1.default(results).toContainEqual(expect_1.default.objectContaining({ field: 2 }));
                                    expect_1.default(results).toContainEqual(expect_1.default.objectContaining({ field: 3 }));
                                    expect_1.default(results).not.toContainEqual(expect_1.default.objectContaining({ field: 1 }));
                                    return [2];
                            }
                        });
                    });
                });
                it('should be able to find by $gte operator', function (context) {
                    return __awaiter(this, void 0, void 0, function () {
                        var storageManager, results;
                        return __generator(this, function (_a) {
                            switch (_a.label) {
                                case 0: return [4, setupSimpleTest({
                                        context: context,
                                        fieldType: fieldType
                                    })];
                                case 1:
                                    storageManager = (_a.sent()).storageManager;
                                    return [4, storageManager.collection('object').createObject({ field: 1 })];
                                case 2:
                                    _a.sent();
                                    return [4, storageManager.collection('object').createObject({ field: 2 })];
                                case 3:
                                    _a.sent();
                                    return [4, storageManager.collection('object').createObject({ field: 3 })];
                                case 4:
                                    _a.sent();
                                    return [4, storageManager.collection('object').findObjects({ field: { $gte: 2 } })];
                                case 5:
                                    results = _a.sent();
                                    expect_1.default(results).toContainEqual(expect_1.default.objectContaining({ field: 2 }));
                                    expect_1.default(results).toContainEqual(expect_1.default.objectContaining({ field: 3 }));
                                    expect_1.default(results).not.toContainEqual(expect_1.default.objectContaining({ field: 1 }));
                                    return [2];
                            }
                        });
                    });
                });
            });
        }
        operatorTests('int');
        operatorTests('timestamp');
    });
    describe('sorting', function () {
        it('should be able to order results in ascending order', function (context) {
            return __awaiter(this, void 0, void 0, function () {
                var storageManager, _a;
                return __generator(this, function (_b) {
                    switch (_b.label) {
                        case 0: return [4, setupSimpleTest({
                                context: context,
                                fieldType: 'int', shouldSupport: ['singleFieldSorting'], testContext: this
                            })];
                        case 1:
                            storageManager = (_b.sent()).storageManager;
                            return [4, storageManager.collection('object').createObject({ field: 2 })];
                        case 2:
                            _b.sent();
                            return [4, storageManager.collection('object').createObject({ field: 1 })];
                        case 3:
                            _b.sent();
                            return [4, storageManager.collection('object').createObject({ field: 3 })];
                        case 4:
                            _b.sent();
                            _a = expect_1.default;
                            return [4, storageManager.collection('object').findObjects({ field: { $gte: 1 } }, { order: [['field', 'asc']] })];
                        case 5:
                            _a.apply(void 0, [_b.sent()]).toEqual([
                                expect_1.default.objectContaining({ field: 1 }),
                                expect_1.default.objectContaining({ field: 2 }),
                                expect_1.default.objectContaining({ field: 3 }),
                            ]);
                            return [2];
                    }
                });
            });
        });
        it('should be able to order results in descending order', function (context) {
            return __awaiter(this, void 0, void 0, function () {
                var storageManager, _a;
                return __generator(this, function (_b) {
                    switch (_b.label) {
                        case 0: return [4, setupSimpleTest({
                                context: context,
                                fieldType: 'int', shouldSupport: ['singleFieldSorting'], testContext: this
                            })];
                        case 1:
                            storageManager = (_b.sent()).storageManager;
                            return [4, storageManager.collection('object').createObject({ field: 2 })];
                        case 2:
                            _b.sent();
                            return [4, storageManager.collection('object').createObject({ field: 1 })];
                        case 3:
                            _b.sent();
                            return [4, storageManager.collection('object').createObject({ field: 3 })];
                        case 4:
                            _b.sent();
                            _a = expect_1.default;
                            return [4, storageManager.collection('object').findObjects({ field: { $gte: 1 } }, { order: [['field', 'desc']] })];
                        case 5:
                            _a.apply(void 0, [_b.sent()]).toEqual([
                                expect_1.default.objectContaining({ field: 3 }),
                                expect_1.default.objectContaining({ field: 2 }),
                                expect_1.default.objectContaining({ field: 1 }),
                            ]);
                            return [2];
                    }
                });
            });
        });
    });
    describe('limiting', function () {
        it('should be able to limit ascending results', function (context) {
            return __awaiter(this, void 0, void 0, function () {
                var storageManager, _a;
                return __generator(this, function (_b) {
                    switch (_b.label) {
                        case 0: return [4, setupSimpleTest({
                                context: context,
                                fieldType: 'int', shouldSupport: ['singleFieldSorting', 'resultLimiting'], testContext: this
                            })];
                        case 1:
                            storageManager = (_b.sent()).storageManager;
                            return [4, storageManager.collection('object').createObject({ field: 2 })];
                        case 2:
                            _b.sent();
                            return [4, storageManager.collection('object').createObject({ field: 1 })];
                        case 3:
                            _b.sent();
                            return [4, storageManager.collection('object').createObject({ field: 3 })];
                        case 4:
                            _b.sent();
                            _a = expect_1.default;
                            return [4, storageManager.collection('object').findObjects({ field: { $gte: 1 } }, { order: [['field', 'asc']], limit: 2 })];
                        case 5:
                            _a.apply(void 0, [_b.sent()]).toEqual([
                                expect_1.default.objectContaining({ field: 1 }),
                                expect_1.default.objectContaining({ field: 2 }),
                            ]);
                            return [2];
                    }
                });
            });
        });
        it('should be able to limit descending results', function (context) {
            return __awaiter(this, void 0, void 0, function () {
                var storageManager, _a;
                return __generator(this, function (_b) {
                    switch (_b.label) {
                        case 0: return [4, setupSimpleTest({
                                context: context,
                                fieldType: 'int', shouldSupport: ['singleFieldSorting', 'resultLimiting'], testContext: this
                            })];
                        case 1:
                            storageManager = (_b.sent()).storageManager;
                            return [4, storageManager.collection('object').createObject({ field: 2 })];
                        case 2:
                            _b.sent();
                            return [4, storageManager.collection('object').createObject({ field: 1 })];
                        case 3:
                            _b.sent();
                            return [4, storageManager.collection('object').createObject({ field: 3 })];
                        case 4:
                            _b.sent();
                            _a = expect_1.default;
                            return [4, storageManager.collection('object').findObjects({ field: { $gte: 1 } }, { order: [['field', 'desc']], limit: 2 })];
                        case 5:
                            _a.apply(void 0, [_b.sent()]).toEqual([
                                expect_1.default.objectContaining({ field: 3 }),
                                expect_1.default.objectContaining({ field: 2 }),
                            ]);
                            return [2];
                    }
                });
            });
        });
    });
    describe('updating', function () {
        it('should be able to update objects by string pk', function (context) {
            return __awaiter(this, void 0, void 0, function () {
                var storageManager, object, foundObject;
                return __generator(this, function (_a) {
                    switch (_a.label) {
                        case 0: return [4, setupUserAdminTest({ context: context })];
                        case 1:
                            storageManager = (_a.sent()).storageManager;
                            return [4, storageManager.collection('user').createObject({ identifier: 'email:joe@doe.com', isActive: false })];
                        case 2:
                            object = (_a.sent()).object;
                            expect_1.default(object.id).not.toBe(undefined);
                            return [4, storageManager.collection('user').updateOneObject({ id: object.id }, { isActive: true })];
                        case 3:
                            _a.sent();
                            return [4, storageManager.collection('user').findOneObject({ id: object.id })];
                        case 4:
                            foundObject = _a.sent();
                            expect_1.default(foundObject).toEqual({
                                id: object.id,
                                identifier: 'email:joe@doe.com', isActive: true,
                                passwordHash: null,
                            });
                            return [2];
                    }
                });
            });
        });
        it('should be able to update objects by string field', function (context) {
            return __awaiter(this, void 0, void 0, function () {
                var storageManager, object, foundObject;
                return __generator(this, function (_a) {
                    switch (_a.label) {
                        case 0: return [4, setupUserAdminTest({ context: context })];
                        case 1:
                            storageManager = (_a.sent()).storageManager;
                            return [4, storageManager.collection('user').createObject({ identifier: 'email:joe@doe.com', isActive: false })];
                        case 2:
                            object = (_a.sent()).object;
                            expect_1.default(object.id).not.toBe(undefined);
                            return [4, storageManager.collection('user').updateObjects({ identifier: 'email:joe@doe.com' }, { isActive: true })];
                        case 3:
                            _a.sent();
                            return [4, storageManager.collection('user').findOneObject({ id: object.id })];
                        case 4:
                            foundObject = _a.sent();
                            expect_1.default(foundObject).toEqual({
                                id: object.id,
                                identifier: 'email:joe@doe.com', isActive: true,
                                passwordHash: null,
                            });
                            return [2];
                    }
                });
            });
        });
    });
    describe('batching', function () {
        it('should correctly do batch operations containing only creates', { shouldSupport: ['executeBatch'] }, function (context) {
            return __awaiter(this, void 0, void 0, function () {
                var storageManager, info;
                return __generator(this, function (_a) {
                    switch (_a.label) {
                        case 0: return [4, setupChildOfTest({ backend: context.backend })];
                        case 1:
                            storageManager = (_a.sent()).storageManager;
                            return [4, storageManager.operation('executeBatch', [
                                    {
                                        placeholder: 'jane',
                                        operation: 'createObject',
                                        collection: 'user',
                                        args: {
                                            displayName: 'Jane'
                                        }
                                    },
                                    {
                                        placeholder: 'joe',
                                        operation: 'createObject',
                                        collection: 'user',
                                        args: {
                                            displayName: 'Joe'
                                        }
                                    },
                                    {
                                        placeholder: 'joeEmail',
                                        operation: 'createObject',
                                        collection: 'email',
                                        args: {
                                            address: 'joe@doe.com'
                                        },
                                        replace: [{
                                                path: 'user',
                                                placeholder: 'joe',
                                            }]
                                    },
                                ])];
                        case 2:
                            info = (_a.sent()).info;
                            expect_1.default(info).toEqual({
                                jane: {
                                    object: expect_1.default.objectContaining({
                                        id: expect_1.default.anything(),
                                        displayName: 'Jane',
                                    })
                                },
                                joe: {
                                    object: expect_1.default.objectContaining({
                                        id: expect_1.default.anything(),
                                        displayName: 'Joe',
                                    })
                                },
                                joeEmail: {
                                    object: expect_1.default.objectContaining({
                                        id: expect_1.default.anything(),
                                        user: expect_1.default.anything(),
                                        address: 'joe@doe.com'
                                    })
                                }
                            });
                            expect_1.default(info['joeEmail']['object']['user']).toEqual(info['joe']['object']['id']);
                            return [2];
                    }
                });
            });
        });
        it('should ignore empty batch operations', { shouldSupport: ['executeBatch'] }, function (context) {
            return __awaiter(this, void 0, void 0, function () {
                var storageManager;
                return __generator(this, function (_a) {
                    switch (_a.label) {
                        case 0: return [4, setupChildOfTest({ backend: context.backend })];
                        case 1:
                            storageManager = (_a.sent()).storageManager;
                            return [4, storageManager.operation('executeBatch', [])];
                        case 2:
                            _a.sent();
                            return [2];
                    }
                });
            });
        });
        it('should support batch operations with compound primary keys');
        it('should support batches with updateObjects operations', { shouldSupport: ['executeBatch'] }, function (context) {
            return __awaiter(this, void 0, void 0, function () {
                var storageManager, object1, object2, _a, _b;
                return __generator(this, function (_c) {
                    switch (_c.label) {
                        case 0: return [4, setupChildOfTest({ backend: context.backend })];
                        case 1:
                            storageManager = (_c.sent()).storageManager;
                            return [4, storageManager.collection('user').createObject({ displayName: 'Jack' })];
                        case 2:
                            object1 = (_c.sent()).object;
                            return [4, storageManager.collection('user').createObject({ displayName: 'Jane' })];
                        case 3:
                            object2 = (_c.sent()).object;
                            return [4, storageManager.operation('executeBatch', [
                                    { operation: 'updateObjects', collection: 'user', where: { id: object1.id }, updates: { displayName: 'Jack 2' } },
                                    { operation: 'updateObjects', collection: 'user', where: { id: object2.id }, updates: { displayName: 'Jane 2' } },
                                ])];
                        case 4:
                            _c.sent();
                            _a = expect_1.default;
                            return [4, storageManager.collection('user').findOneObject({ id: object1.id })];
                        case 5:
                            _b = [
                                _c.sent()
                            ];
                            return [4, storageManager.collection('user').findOneObject({ id: object2.id })];
                        case 6:
                            _a.apply(void 0, [_b.concat([
                                    _c.sent()
                                ])]).toEqual([
                                { id: object1.id, displayName: 'Jack 2' },
                                { id: object2.id, displayName: 'Jane 2' },
                            ]);
                            return [2];
                    }
                });
            });
        });
        it('should support batches with deleteObjects operations', { shouldSupport: ['executeBatch'] }, function (context) {
            return __awaiter(this, void 0, void 0, function () {
                var storageManager, object1, object2, _a, _b;
                return __generator(this, function (_c) {
                    switch (_c.label) {
                        case 0: return [4, setupChildOfTest({ backend: context.backend })];
                        case 1:
                            storageManager = (_c.sent()).storageManager;
                            return [4, storageManager.collection('user').createObject({ displayName: 'Jack' })];
                        case 2:
                            object1 = (_c.sent()).object;
                            return [4, storageManager.collection('user').createObject({ displayName: 'Jane' })];
                        case 3:
                            object2 = (_c.sent()).object;
                            return [4, storageManager.operation('executeBatch', [
                                    { operation: 'deleteObjects', collection: 'user', where: { id: object1.id } },
                                    { operation: 'deleteObjects', collection: 'user', where: { id: object2.id } },
                                ])];
                        case 4:
                            _c.sent();
                            _a = expect_1.default;
                            return [4, storageManager.collection('user').findOneObject({ id: object1.id })];
                        case 5:
                            _b = [
                                _c.sent()
                            ];
                            return [4, storageManager.collection('user').findOneObject({ id: object2.id })];
                        case 6:
                            _a.apply(void 0, [_b.concat([
                                    _c.sent()
                                ])]).toEqual([
                                null,
                                null,
                            ]);
                            return [2];
                    }
                });
            });
        });
    });
    describe('deletion', function () {
        it('should be able to delete single objects by pk', function (context) {
            return __awaiter(this, void 0, void 0, function () {
                var storageManager, object1, object2, _a;
                return __generator(this, function (_b) {
                    switch (_b.label) {
                        case 0: return [4, setupSimpleTest({
                                context: context,
                                fieldType: 'int'
                            })];
                        case 1:
                            storageManager = (_b.sent()).storageManager;
                            return [4, storageManager.collection('object').createObject({ field: 1 })];
                        case 2:
                            object1 = (_b.sent()).object;
                            return [4, storageManager.collection('object').createObject({ field: 2 })];
                        case 3:
                            object2 = (_b.sent()).object;
                            return [4, storageManager.collection('object').deleteOneObject(object1)];
                        case 4:
                            _b.sent();
                            _a = expect_1.default;
                            return [4, storageManager.collection('object').findObjects({})];
                        case 5:
                            _a.apply(void 0, [_b.sent()]).toEqual([
                                expect_1.default.objectContaining({ id: object2.id })
                            ]);
                            return [2];
                    }
                });
            });
        });
        it('should be able to delete multiple objects by pk', function (context) {
            return __awaiter(this, void 0, void 0, function () {
                var storageManager, object1, object2, object3, results, _a;
                return __generator(this, function (_b) {
                    switch (_b.label) {
                        case 0: return [4, setupSimpleTest({
                                context: context,
                                fieldType: 'int'
                            })];
                        case 1:
                            storageManager = (_b.sent()).storageManager;
                            return [4, storageManager.collection('object').createObject({ field: 1 })];
                        case 2:
                            object1 = (_b.sent()).object;
                            return [4, storageManager.collection('object').createObject({ field: 2 })];
                        case 3:
                            object2 = (_b.sent()).object;
                            return [4, storageManager.collection('object').createObject({ field: 3 })];
                        case 4:
                            object3 = (_b.sent()).object;
                            return [4, storageManager.collection('object').deleteObjects({ id: { $in: [object1.id, object2.id] } })];
                        case 5:
                            _b.sent();
                            return [4, storageManager.collection('object').findObjects({})];
                        case 6:
                            results = _b.sent();
                            _a = expect_1.default;
                            return [4, storageManager.collection('object').findObjects({})];
                        case 7:
                            _a.apply(void 0, [_b.sent()]).toEqual([
                                expect_1.default.objectContaining({ id: object3.id })
                            ]);
                            return [2];
                    }
                });
            });
        });
    });
    describe('counting', function () {
        it('should be able to count all objects', { shouldSupport: ['count'] }, function (context) {
            return __awaiter(this, void 0, void 0, function () {
                var storageManager, object1, object2, _a;
                return __generator(this, function (_b) {
                    switch (_b.label) {
                        case 0: return [4, setupSimpleTest({
                                context: context,
                                fieldType: 'int'
                            })];
                        case 1:
                            storageManager = (_b.sent()).storageManager;
                            return [4, storageManager.collection('object').createObject({ field: 1 })];
                        case 2:
                            object1 = (_b.sent()).object;
                            return [4, storageManager.collection('object').createObject({ field: 2 })];
                        case 3:
                            object2 = (_b.sent()).object;
                            _a = expect_1.default;
                            return [4, storageManager.collection('object').countObjects({})];
                        case 4:
                            _a.apply(void 0, [_b.sent()]).toEqual(2);
                            return [2];
                    }
                });
            });
        });
        it('should be able to count objects filtered by field equality', { shouldSupport: ['count'] }, function (context) {
            return __awaiter(this, void 0, void 0, function () {
                var storageManager, object1, object2, _a;
                return __generator(this, function (_b) {
                    switch (_b.label) {
                        case 0: return [4, setupSimpleTest({
                                context: context,
                                fieldType: 'int'
                            })];
                        case 1:
                            storageManager = (_b.sent()).storageManager;
                            return [4, storageManager.collection('object').createObject({ field: 1 })];
                        case 2:
                            object1 = (_b.sent()).object;
                            return [4, storageManager.collection('object').createObject({ field: 2 })];
                        case 3:
                            object2 = (_b.sent()).object;
                            _a = expect_1.default;
                            return [4, storageManager.collection('object').countObjects({ field: 2 })];
                        case 4:
                            _a.apply(void 0, [_b.sent()]).toEqual(1);
                            return [2];
                    }
                });
            });
        });
        it('should be able to count objects filtered by field $lt comparison', { shouldSupport: ['count'] }, function (context) {
            return __awaiter(this, void 0, void 0, function () {
                var storageManager, object1, object2, _a;
                return __generator(this, function (_b) {
                    switch (_b.label) {
                        case 0: return [4, setupSimpleTest({
                                context: context,
                                fieldType: 'int'
                            })];
                        case 1:
                            storageManager = (_b.sent()).storageManager;
                            return [4, storageManager.collection('object').createObject({ field: 1 })];
                        case 2:
                            object1 = (_b.sent()).object;
                            return [4, storageManager.collection('object').createObject({ field: 2 })];
                        case 3:
                            object2 = (_b.sent()).object;
                            _a = expect_1.default;
                            return [4, storageManager.collection('object').countObjects({ field: { $lt: 2 } })];
                        case 4:
                            _a.apply(void 0, [_b.sent()]).toEqual(1);
                            return [2];
                    }
                });
            });
        });
    });
    describe('relationships', function () {
        var _loop_1 = function (relationshipType) {
            it("should correctly store objects with " + relationshipType + " relationships with a custom fieldName", function (context) {
                return __awaiter(this, void 0, void 0, function () {
                    var storageManager, user, email;
                    return __generator(this, function (_a) {
                        switch (_a.label) {
                            case 0: return [4, setupChildOfTest({
                                    backend: context.backend,
                                    relationshipType: relationshipType, relationshipOptions: { fieldName: 'userId' }
                                })];
                            case 1:
                                storageManager = (_a.sent()).storageManager;
                                return [4, storageManager.collection('user').createObject({ displayName: 'Joe' })];
                            case 2:
                                user = (_a.sent()).object;
                                return [4, storageManager.collection('email').createObject({ user: user.id, address: 'joe@joe.com' })];
                            case 3:
                                email = (_a.sent()).object;
                                expect_1.default(email).toEqual({ id: expect_1.default.anything(), address: 'joe@joe.com', user: user.id });
                                return [2];
                        }
                    });
                });
            });
            it("should correctly find objects filtered by " + relationshipType + " relationships with a custom fieldName", function (context) {
                return __awaiter(this, void 0, void 0, function () {
                    var storageManager, user, email, _a;
                    return __generator(this, function (_b) {
                        switch (_b.label) {
                            case 0: return [4, setupChildOfTest({
                                    backend: context.backend,
                                    relationshipType: relationshipType, relationshipOptions: { fieldName: 'userId' }
                                })];
                            case 1:
                                storageManager = (_b.sent()).storageManager;
                                return [4, storageManager.collection('user').createObject({ displayName: 'Joe' })];
                            case 2:
                                user = (_b.sent()).object;
                                return [4, storageManager.collection('email').createObject({ user: user.id, address: 'joe@joe.com' })];
                            case 3:
                                email = (_b.sent()).object;
                                _a = expect_1.default;
                                return [4, storageManager.collection('email').findObject({ user: user.id })];
                            case 4:
                                _a.apply(void 0, [_b.sent()]).toEqual(email);
                                return [2];
                        }
                    });
                });
            });
            it("should correctly delete objects filtered by " + relationshipType + " relationships with a custom fieldName", function (context) {
                return __awaiter(this, void 0, void 0, function () {
                    var storageManager, user, user2, email, email2, _a, _b;
                    return __generator(this, function (_c) {
                        switch (_c.label) {
                            case 0: return [4, setupChildOfTest({
                                    backend: context.backend,
                                    relationshipType: relationshipType, relationshipOptions: { fieldName: 'userId' }
                                })];
                            case 1:
                                storageManager = (_c.sent()).storageManager;
                                return [4, storageManager.collection('user').createObject({ displayName: 'Joe' })];
                            case 2:
                                user = (_c.sent()).object;
                                return [4, storageManager.collection('user').createObject({ displayName: 'Jack' })];
                            case 3:
                                user2 = (_c.sent()).object;
                                return [4, storageManager.collection('email').createObject({ user: user.id, address: 'joe@joe.com' })];
                            case 4:
                                email = (_c.sent()).object;
                                return [4, storageManager.collection('email').createObject({ user: user2.id, address: 'jack@joe.com' })];
                            case 5:
                                email2 = (_c.sent()).object;
                                return [4, storageManager.collection('email').deleteObjects({ user: user2.id })];
                            case 6:
                                _c.sent();
                                _a = expect_1.default;
                                return [4, storageManager.collection('email').findObject({ user: user.id })];
                            case 7:
                                _a.apply(void 0, [_c.sent()]).toEqual(email);
                                _b = expect_1.default;
                                return [4, storageManager.collection('email').findObject({ user: user2.id })];
                            case 8:
                                _b.apply(void 0, [_c.sent()]).toEqual(null);
                                return [2];
                        }
                    });
                });
            });
        };
        for (var _i = 0, _a = ['childOf', 'singleChildOf']; _i < _a.length; _i++) {
            var relationshipType = _a[_i];
            _loop_1(relationshipType);
        }
    });
    describe('custom fields', function () {
        var ReadWriteCustomField = (function (_super) {
            __extends(ReadWriteCustomField, _super);
            function ReadWriteCustomField() {
                var _this = _super !== null && _super.apply(this, arguments) || this;
                _this.primitiveType = 'string';
                return _this;
            }
            ReadWriteCustomField.prototype.prepareForStorage = function (value) {
                return __awaiter(this, void 0, void 0, function () {
                    return __generator(this, function (_a) {
                        return [2, "Stored: " + value];
                    });
                });
            };
            ReadWriteCustomField.prototype.prepareFromStorage = function (value) {
                return __awaiter(this, void 0, void 0, function () {
                    return __generator(this, function (_a) {
                        return [2, "Found: " + value];
                    });
                });
            };
            return ReadWriteCustomField;
        }(types_1.Field));
        var WriteOnlyCustomField = (function (_super) {
            __extends(WriteOnlyCustomField, _super);
            function WriteOnlyCustomField() {
                var _this = _super !== null && _super.apply(this, arguments) || this;
                _this.primitiveType = 'string';
                return _this;
            }
            WriteOnlyCustomField.prototype.prepareForStorage = function (value) {
                return __awaiter(this, void 0, void 0, function () {
                    return __generator(this, function (_a) {
                        return [2, "Stored: " + value];
                    });
                });
            };
            return WriteOnlyCustomField;
        }(types_1.Field));
        function setupTest(context, options) {
            return __awaiter(this, void 0, void 0, function () {
                var fieldTypes, storageManager;
                return __generator(this, function (_a) {
                    switch (_a.label) {
                        case 0:
                            fieldTypes = new fields_1.FieldTypeRegistry();
                            fieldTypes.registerType('random-key', options.customField);
                            return [4, setupSimpleTest({
                                    context: context, fieldTypes: fieldTypes, fields: {
                                        fieldString: { type: 'string' },
                                        fieldCustom: { type: 'random-key', optional: true },
                                    }
                                })];
                        case 1:
                            storageManager = (_a.sent()).storageManager;
                            return [2, { storageManager: storageManager }];
                    }
                });
            });
        }
        it('should correctly process custom fields on create and find', { shouldSupport: ['customFields'] }, function (context) { return __awaiter(_this, void 0, void 0, function () {
            var storageManager, newObject, foundObjects;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0: return [4, setupTest(context, { customField: ReadWriteCustomField })];
                    case 1:
                        storageManager = (_a.sent()).storageManager;
                        return [4, storageManager.collection('object').createObject({
                                fieldString: 'test',
                                fieldCustom: 'bla'
                            })];
                    case 2:
                        newObject = (_a.sent()).object;
                        expect_1.default(newObject).toEqual({
                            id: expect_1.default.anything(),
                            fieldString: 'test',
                            fieldCustom: 'bla'
                        });
                        return [4, storageManager.collection('object').findObjects({})];
                    case 3:
                        foundObjects = _a.sent();
                        expect_1.default(foundObjects).toEqual([{
                                id: newObject.id,
                                fieldString: 'test',
                                fieldCustom: 'Found: Stored: bla',
                            }]);
                        return [2];
                }
            });
        }); });
        it('should not try to process custom fields that are not present on object when ' +
            'doing an update on an object without a custom field that modifies both reads and writes present', { shouldSupport: ['customFields'] }, function (context) { return __awaiter(_this, void 0, void 0, function () {
            var storageManager, newObject, foundObjectsBeforeUpdate, foundObjectAfterUpdate;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0: return [4, setupTest(context, { customField: ReadWriteCustomField })];
                    case 1:
                        storageManager = (_a.sent()).storageManager;
                        return [4, storageManager.collection('object').createObject({
                                fieldString: 'test'
                            })];
                    case 2:
                        newObject = (_a.sent()).object;
                        expect_1.default(newObject).toEqual({
                            id: expect_1.default.anything(),
                            fieldString: 'test',
                            fieldCustom: null,
                        });
                        return [4, storageManager.collection('object').findObjects({})];
                    case 3:
                        foundObjectsBeforeUpdate = _a.sent();
                        expect_1.default(foundObjectsBeforeUpdate).toEqual([{
                                id: newObject.id,
                                fieldString: 'test',
                                fieldCustom: 'Found: Stored: undefined',
                            }]);
                        return [4, storageManager.collection('object').updateObjects({ id: newObject.id }, { fieldString: 'new test' })];
                    case 4:
                        _a.sent();
                        return [4, storageManager.collection('object').findObjects({})];
                    case 5:
                        foundObjectAfterUpdate = _a.sent();
                        expect_1.default(foundObjectAfterUpdate).toEqual([{
                                id: newObject.id,
                                fieldString: 'new test',
                                fieldCustom: 'Found: Stored: undefined',
                            }]);
                        return [2];
                }
            });
        }); });
        it('should not try to process custom fields that are not present on object when ' +
            'doing an update on an object with a custom field that modifies both reads and writes present', { shouldSupport: ['customFields'] }, function (context) { return __awaiter(_this, void 0, void 0, function () {
            var storageManager, newObject, foundObjectsBeforeUpdate, foundObjectAfterUpdate;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0: return [4, setupTest(context, { customField: ReadWriteCustomField })];
                    case 1:
                        storageManager = (_a.sent()).storageManager;
                        return [4, storageManager.collection('object').createObject({
                                fieldString: 'test',
                                fieldCustom: 'bla'
                            })];
                    case 2:
                        newObject = (_a.sent()).object;
                        expect_1.default(newObject).toEqual({
                            id: expect_1.default.anything(),
                            fieldString: 'test',
                            fieldCustom: 'bla',
                        });
                        return [4, storageManager.collection('object').findObjects({})];
                    case 3:
                        foundObjectsBeforeUpdate = _a.sent();
                        expect_1.default(foundObjectsBeforeUpdate).toEqual([{
                                id: newObject.id,
                                fieldString: 'test',
                                fieldCustom: 'Found: Stored: bla',
                            }]);
                        return [4, storageManager.collection('object').updateObjects({ id: newObject.id }, { fieldString: 'new test' })];
                    case 4:
                        _a.sent();
                        return [4, storageManager.collection('object').findObjects({})];
                    case 5:
                        foundObjectAfterUpdate = _a.sent();
                        expect_1.default(foundObjectAfterUpdate).toEqual([{
                                id: newObject.id,
                                fieldString: 'new test',
                                fieldCustom: 'Found: Stored: bla',
                            }]);
                        return [2];
                }
            });
        }); });
        it('should not try to process custom fields that are not present on object when ' +
            'doing an update without a custom field that only modifies writes present', { shouldSupport: ['customFields'] }, function (context) { return __awaiter(_this, void 0, void 0, function () {
            var storageManager, newObject, foundObjectsBeforeUpdate, foundObjectAfterUpdate;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0: return [4, setupTest(context, { customField: WriteOnlyCustomField })];
                    case 1:
                        storageManager = (_a.sent()).storageManager;
                        return [4, storageManager.collection('object').createObject({
                                fieldString: 'test'
                            })];
                    case 2:
                        newObject = (_a.sent()).object;
                        expect_1.default(newObject).toEqual({
                            id: expect_1.default.anything(),
                            fieldString: 'test',
                            fieldCustom: null,
                        });
                        return [4, storageManager.collection('object').findObjects({})];
                    case 3:
                        foundObjectsBeforeUpdate = _a.sent();
                        expect_1.default(foundObjectsBeforeUpdate).toEqual([{
                                id: newObject.id,
                                fieldString: 'test',
                                fieldCustom: 'Stored: undefined',
                            }]);
                        return [4, storageManager.collection('object').updateObjects({ id: newObject.id }, { fieldString: 'new test' })];
                    case 4:
                        _a.sent();
                        return [4, storageManager.collection('object').findObjects({})];
                    case 5:
                        foundObjectAfterUpdate = _a.sent();
                        expect_1.default(foundObjectAfterUpdate).toEqual([{
                                id: newObject.id,
                                fieldString: 'new test',
                                fieldCustom: 'Stored: undefined',
                            }]);
                        return [2];
                }
            });
        }); });
        it('should not try to process custom fields that are not present on object when ' +
            'doing an update with a custom field that only modifies writes present', { shouldSupport: ['customFields'] }, function (context) { return __awaiter(_this, void 0, void 0, function () {
            var storageManager, newObject, foundObjectsBeforeUpdate, foundObjectAfterUpdate;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0: return [4, setupTest(context, { customField: WriteOnlyCustomField })];
                    case 1:
                        storageManager = (_a.sent()).storageManager;
                        return [4, storageManager.collection('object').createObject({
                                fieldString: 'test',
                                fieldCustom: 'bla',
                            })];
                    case 2:
                        newObject = (_a.sent()).object;
                        expect_1.default(newObject).toEqual({
                            id: expect_1.default.anything(),
                            fieldString: 'test',
                            fieldCustom: 'bla',
                        });
                        return [4, storageManager.collection('object').findObjects({})];
                    case 3:
                        foundObjectsBeforeUpdate = _a.sent();
                        expect_1.default(foundObjectsBeforeUpdate).toEqual([{
                                id: newObject.id,
                                fieldString: 'test',
                                fieldCustom: 'Stored: bla',
                            }]);
                        return [4, storageManager.collection('object').updateObjects({ id: newObject.id }, { fieldString: 'new test' })];
                    case 4:
                        _a.sent();
                        return [4, storageManager.collection('object').findObjects({})];
                    case 5:
                        foundObjectAfterUpdate = _a.sent();
                        expect_1.default(foundObjectAfterUpdate).toEqual([{
                                id: newObject.id,
                                fieldString: 'new test',
                                fieldCustom: 'Stored: bla',
                            }]);
                        return [2];
                }
            });
        }); });
    });
}
exports.testStorageBackendOperations = testStorageBackendOperations;
//# sourceMappingURL=index.tests.js.map