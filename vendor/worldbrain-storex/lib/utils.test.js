"use strict";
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
var expect = require('expect');
var omit = require('lodash/omit');
var index_tests_1 = require("./index.tests");
var utils_1 = require("./utils");
var _1 = __importDefault(require("."));
describe('Create object operation dissecting', function () {
    it('should correctly dissect a createObject operation with no relationships', function () { return __awaiter(void 0, void 0, void 0, function () {
        var storageManager, testObject;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: return [4, index_tests_1.createTestStorageManager({
                        configure: function () { return null; }
                    })];
                case 1:
                    storageManager = _a.sent();
                    testObject = index_tests_1.generateTestObject({ email: 'foo@test.com', passwordHash: 'notahash', expires: 10 });
                    delete testObject['emails'];
                    expect(utils_1.dissectCreateObjectOperation({
                        operation: 'createObject',
                        collection: 'user',
                        args: testObject
                    }, storageManager.registry)).toEqual({
                        objects: [
                            {
                                placeholder: 1,
                                collection: 'user',
                                path: [],
                                object: omit(testObject, 'emails'),
                                relations: {}
                            },
                        ]
                    });
                    return [2];
            }
        });
    }); });
    it('should correctly dissect a createObject operation childOf relationships', function () { return __awaiter(void 0, void 0, void 0, function () {
        var storageManager, testObject;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: return [4, index_tests_1.createTestStorageManager({
                        configure: function () { return null; }
                    })];
                case 1:
                    storageManager = _a.sent();
                    testObject = index_tests_1.generateTestObject({ email: 'foo@test.com', passwordHash: 'notahash', expires: 10 });
                    delete testObject.emails[0].verificationCode;
                    expect(utils_1.dissectCreateObjectOperation({
                        operation: 'createObject',
                        collection: 'user',
                        args: testObject
                    }, storageManager.registry)).toEqual({
                        objects: [
                            {
                                placeholder: 1,
                                collection: 'user',
                                path: [],
                                object: omit(testObject, 'emails'),
                                relations: {},
                            },
                            {
                                placeholder: 2,
                                collection: 'userEmail',
                                path: ['emails', 0],
                                object: omit(testObject.emails[0], 'verificationCode'),
                                relations: {
                                    user: 1
                                },
                            },
                        ]
                    });
                    return [2];
            }
        });
    }); });
    it('should correctly dissect a createObject operation childOf and singleChildOf relationships', function () { return __awaiter(void 0, void 0, void 0, function () {
        var storageManager, testObject;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: return [4, index_tests_1.createTestStorageManager({
                        configure: function () { return null; }
                    })];
                case 1:
                    storageManager = _a.sent();
                    testObject = index_tests_1.generateTestObject({ email: 'foo@test.com', passwordHash: 'notahash', expires: 10 });
                    expect(utils_1.dissectCreateObjectOperation({
                        operation: 'createObject',
                        collection: 'user',
                        args: testObject
                    }, storageManager.registry)).toEqual({
                        objects: [
                            {
                                placeholder: 1,
                                collection: 'user',
                                path: [],
                                object: omit(testObject, 'emails'),
                                relations: {},
                            },
                            {
                                placeholder: 2,
                                collection: 'userEmail',
                                path: ['emails', 0],
                                object: omit(testObject.emails[0], 'verificationCode'),
                                relations: {
                                    user: 1
                                },
                            },
                            {
                                placeholder: 3,
                                collection: 'userEmailVerificationCode',
                                path: ['emails', 0, 'verificationCode'],
                                object: omit(testObject.emails[0].verificationCode),
                                relations: {
                                    userEmail: 2
                                },
                            },
                        ]
                    });
                    return [2];
            }
        });
    }); });
    it('should correctly dissect a createObject operation childOf and singleChildOf relationships with custom placeholder generation', function () { return __awaiter(void 0, void 0, void 0, function () {
        var storageManager, testObject;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: return [4, index_tests_1.createTestStorageManager({
                        configure: function () { return null; }
                    })];
                case 1:
                    storageManager = _a.sent();
                    testObject = index_tests_1.generateTestObject({ email: 'foo@test.com', passwordHash: 'notahash', expires: 10 });
                    expect(utils_1.dissectCreateObjectOperation({
                        operation: 'createObject',
                        collection: 'user',
                        args: testObject
                    }, storageManager.registry, {
                        generatePlaceholder: (function () {
                            var placeholdersGenerated = 0;
                            return function () { return "custom-" + ++placeholdersGenerated; };
                        })(),
                    })).toEqual({
                        objects: [
                            {
                                placeholder: 'custom-1',
                                collection: 'user',
                                path: [],
                                object: omit(testObject, 'emails'),
                                relations: {},
                            },
                            {
                                placeholder: 'custom-2',
                                collection: 'userEmail',
                                path: ['emails', 0],
                                object: omit(testObject.emails[0], 'verificationCode'),
                                relations: {
                                    user: 'custom-1'
                                },
                            },
                            {
                                placeholder: 'custom-3',
                                collection: 'userEmailVerificationCode',
                                path: ['emails', 0, 'verificationCode'],
                                object: omit(testObject.emails[0].verificationCode),
                                relations: {
                                    userEmail: 'custom-2'
                                },
                            },
                        ]
                    });
                    return [2];
            }
        });
    }); });
});
describe('Converting dissected create operation to batch', function () {
    it('should work', function () { return __awaiter(void 0, void 0, void 0, function () {
        var storageManager, testObject, dissection;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: return [4, index_tests_1.createTestStorageManager({
                        configure: function () { return null; }
                    })];
                case 1:
                    storageManager = _a.sent();
                    testObject = index_tests_1.generateTestObject({ email: 'foo@test.com', passwordHash: 'notahash', expires: 10 });
                    dissection = utils_1.dissectCreateObjectOperation({
                        operation: 'createObject',
                        collection: 'user',
                        args: testObject
                    }, storageManager.registry);
                    expect(utils_1.convertCreateObjectDissectionToBatch(dissection)).toEqual([
                        {
                            placeholder: '1',
                            operation: 'createObject',
                            collection: 'user',
                            args: omit(testObject, 'emails'),
                            replace: [],
                        },
                        {
                            placeholder: '2',
                            operation: 'createObject',
                            collection: 'userEmail',
                            args: omit(testObject.emails[0], 'verificationCode'),
                            replace: [{
                                    path: 'user',
                                    placeholder: '1',
                                }]
                        },
                        {
                            placeholder: '3',
                            operation: 'createObject',
                            collection: 'userEmailVerificationCode',
                            args: testObject.emails[0].verificationCode,
                            replace: [{
                                    path: 'userEmail',
                                    placeholder: '2',
                                }]
                        },
                    ]);
                    return [2];
            }
        });
    }); });
    it('should work keep placeholders', function () { return __awaiter(void 0, void 0, void 0, function () {
        var storageManager, testObject, dissection;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: return [4, index_tests_1.createTestStorageManager({
                        configure: function () { return null; }
                    })];
                case 1:
                    storageManager = _a.sent();
                    testObject = index_tests_1.generateTestObject({ email: 'foo@test.com', passwordHash: 'notahash', expires: 10 });
                    dissection = utils_1.dissectCreateObjectOperation({
                        operation: 'createObject',
                        collection: 'user',
                        args: testObject
                    }, storageManager.registry, { generatePlaceholder: (function () {
                            var placeholdersGenerated = 0;
                            return function () { return "custom-" + ++placeholdersGenerated; };
                        })() });
                    expect(utils_1.convertCreateObjectDissectionToBatch(dissection)).toEqual([
                        {
                            placeholder: 'custom-1',
                            operation: 'createObject',
                            collection: 'user',
                            args: omit(testObject, 'emails'),
                            replace: [],
                        },
                        {
                            placeholder: 'custom-2',
                            operation: 'createObject',
                            collection: 'userEmail',
                            args: omit(testObject.emails[0], 'verificationCode'),
                            replace: [{
                                    path: 'user',
                                    placeholder: 'custom-1',
                                }]
                        },
                        {
                            placeholder: 'custom-3',
                            operation: 'createObject',
                            collection: 'userEmailVerificationCode',
                            args: testObject.emails[0].verificationCode,
                            replace: [{
                                    path: 'userEmail',
                                    placeholder: 'custom-2',
                                }]
                        },
                    ]);
                    return [2];
            }
        });
    }); });
});
describe('setIn()', function () {
    it('should modify an object by path', function () {
        var obj = { x: { foo: [{ bar: 3 }, { bar: 5 }] } };
        utils_1.setIn(obj, ['x', 'foo', 1, 'bar'], 10);
        expect(obj).toEqual({
            x: { foo: [
                    { bar: 3 },
                    { bar: 10 }
                ] }
        });
    });
});
describe('Primary key utils', function () {
    function setupTest(config) {
        return __awaiter(this, void 0, void 0, function () {
            var backend, storageManager;
            var _this = this;
            return __generator(this, function (_a) {
                backend = {
                    configure: function () { return null; },
                    operation: function () {
                        var args = [];
                        for (var _i = 0; _i < arguments.length; _i++) {
                            args[_i] = arguments[_i];
                        }
                        return __awaiter(_this, void 0, void 0, function () { return __generator(this, function (_a) {
                            return [2, ({ args: args })];
                        }); });
                    }
                };
                storageManager = new _1.default({ backend: backend });
                storageManager.registry.registerCollections(config.collections);
                return [2, { storageManager: storageManager }];
            });
        });
    }
    describe('getObjectPk()', function () {
        it('should work for an object with a single field pk', function () { return __awaiter(void 0, void 0, void 0, function () {
            var storageManager;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0: return [4, setupTest({ collections: {
                                user: {
                                    version: new Date('2019-02-19'),
                                    fields: {
                                        displayName: { type: 'string' }
                                    }
                                }
                            } })];
                    case 1:
                        storageManager = (_a.sent()).storageManager;
                        expect(utils_1.getObjectPk({ id: 1, displayName: 'Joe' }, 'user', storageManager.registry)).toEqual(1);
                        return [2];
                }
            });
        }); });
        it('should work for an object with a compound pk', function () { return __awaiter(void 0, void 0, void 0, function () {
            var storageManager;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0: return [4, setupTest({ collections: {
                                user: {
                                    version: new Date('2019-02-19'),
                                    fields: {
                                        firstName: { type: 'string' },
                                        lastName: { type: 'string' },
                                        email: { type: 'string' }
                                    },
                                    pkIndex: ['firstName', 'lastName']
                                }
                            } })];
                    case 1:
                        storageManager = (_a.sent()).storageManager;
                        expect(utils_1.getObjectPk({ firstName: 'Joe', lastName: 'Doe', email: 'bla@bla.com' }, 'user', storageManager.registry)).toEqual(['Joe', 'Doe']);
                        return [2];
                }
            });
        }); });
    });
    describe('getObjectWithoutPk()', function () {
        it('should work for an object with a single field pk', function () { return __awaiter(void 0, void 0, void 0, function () {
            var storageManager;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0: return [4, setupTest({ collections: {
                                user: {
                                    version: new Date('2019-02-19'),
                                    fields: {
                                        displayName: { type: 'string' }
                                    }
                                }
                            } })];
                    case 1:
                        storageManager = (_a.sent()).storageManager;
                        expect(utils_1.getObjectWithoutPk({ id: 1, displayName: 'Joe' }, 'user', storageManager.registry)).toEqual({ displayName: 'Joe' });
                        return [2];
                }
            });
        }); });
        it('should work for an object with a compound pk', function () { return __awaiter(void 0, void 0, void 0, function () {
            var storageManager;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0: return [4, setupTest({ collections: {
                                user: {
                                    version: new Date('2019-02-19'),
                                    fields: {
                                        firstName: { type: 'string' },
                                        lastName: { type: 'string' },
                                        email: { type: 'string' }
                                    },
                                    pkIndex: ['firstName', 'lastName']
                                }
                            } })];
                    case 1:
                        storageManager = (_a.sent()).storageManager;
                        expect(utils_1.getObjectWithoutPk({ firstName: 'Joe', lastName: 'Doe', email: 'bla@bla.com' }, 'user', storageManager.registry)).toEqual({ email: 'bla@bla.com' });
                        return [2];
                }
            });
        }); });
    });
    describe('setObjectPk()', function () {
        it('should work for an object with a single field pk', function () { return __awaiter(void 0, void 0, void 0, function () {
            var storageManager, object, returned;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0: return [4, setupTest({ collections: {
                                user: {
                                    version: new Date('2019-02-19'),
                                    fields: {
                                        displayName: { type: 'string' }
                                    }
                                }
                            } })];
                    case 1:
                        storageManager = (_a.sent()).storageManager;
                        object = { displayName: 'Joe' };
                        returned = utils_1.setObjectPk(object, 2, 'user', storageManager.registry);
                        expect(object).toEqual({ id: 2, displayName: 'Joe' });
                        expect(returned).toEqual(object);
                        return [2];
                }
            });
        }); });
        it('should work for an object with a compound pk', function () { return __awaiter(void 0, void 0, void 0, function () {
            var storageManager, object, returned;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0: return [4, setupTest({ collections: {
                                user: {
                                    version: new Date('2019-02-19'),
                                    fields: {
                                        firstName: { type: 'string' },
                                        lastName: { type: 'string' },
                                        email: { type: 'string' }
                                    },
                                    pkIndex: ['firstName', 'lastName']
                                }
                            } })];
                    case 1:
                        storageManager = (_a.sent()).storageManager;
                        object = { email: 'joe@doe.com' };
                        returned = utils_1.setObjectPk(object, ['Joe', 'Doe'], 'user', storageManager.registry);
                        expect(object).toEqual({ firstName: 'Joe', lastName: 'Doe', email: 'joe@doe.com' });
                        expect(returned).toEqual(object);
                        return [2];
                }
            });
        }); });
    });
});
//# sourceMappingURL=utils.test.js.map