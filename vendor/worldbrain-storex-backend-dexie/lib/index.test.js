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
Object.defineProperty(exports, "__esModule", { value: true });
var expect = require("expect");
var index_tests_1 = require("@worldbrain/storex/lib/index.tests");
var memex_stemmer_1 = require("@worldbrain/memex-stemmer");
var _1 = require(".");
var in_memory_1 = require("./in-memory");
var storex_1 = require("@worldbrain/storex");
var utils_1 = require("./utils");
describe('Dexie StorageBackend integration tests', function () {
    index_tests_1.testStorageBackend(function () { return __awaiter(void 0, void 0, void 0, function () {
        return __generator(this, function (_a) {
            return [2, new _1.DexieStorageBackend({
                    dbName: 'unittest',
                    idbImplementation: in_memory_1.default(),
                })];
        });
    }); });
});
describe('Dexie StorageBackend full-text search with Memex stemmer tests', function () {
    describe('with single stemmer', function () {
        index_tests_1.testStorageBackendFullTextSearch(function () { return __awaiter(void 0, void 0, void 0, function () {
            return __generator(this, function (_a) {
                return [2, new _1.DexieStorageBackend({
                        dbName: 'unittest',
                        idbImplementation: in_memory_1.default(),
                        stemmer: memex_stemmer_1.default,
                    })];
            });
        }); });
    });
    describe('with stemmer selector', function () {
        index_tests_1.testStorageBackendFullTextSearch(function () { return __awaiter(void 0, void 0, void 0, function () {
            return __generator(this, function (_a) {
                return [2, new _1.DexieStorageBackend({
                        dbName: 'unittest',
                        idbImplementation: in_memory_1.default(),
                        stemmerSelector: function () { return memex_stemmer_1.default; },
                    })];
            });
        }); });
    });
});
describe('Dexie StorageBackend batch operations', function () {
    function setupTest(_a) {
        var _b = (_a === void 0 ? {} : _a).userFields, userFields = _b === void 0 ? null : _b;
        return __awaiter(this, void 0, void 0, function () {
            var backend, storageManager;
            return __generator(this, function (_c) {
                switch (_c.label) {
                    case 0:
                        backend = new _1.DexieStorageBackend({
                            dbName: 'unittest',
                            idbImplementation: in_memory_1.default(),
                        });
                        storageManager = new storex_1.default({ backend: backend });
                        storageManager.registry.registerCollections({
                            user: {
                                version: new Date(2019, 1, 1),
                                fields: userFields || {
                                    displayName: { type: 'string' },
                                },
                            },
                            email: {
                                version: new Date(2019, 1, 1),
                                fields: {
                                    displayName: { type: 'string' },
                                },
                                relationships: [{ childOf: 'user' }],
                            },
                        });
                        return [4, storageManager.finishInitialization()];
                    case 1:
                        _c.sent();
                        return [2, { storageManager: storageManager }];
                }
            });
        });
    }
    it('should support batches with updateObject operations', function () { return __awaiter(void 0, void 0, void 0, function () {
        var storageManager, object1, object2, _a, _b;
        return __generator(this, function (_c) {
            switch (_c.label) {
                case 0: return [4, setupTest()];
                case 1:
                    storageManager = (_c.sent()).storageManager;
                    return [4, storageManager
                            .collection('user')
                            .createObject({ displayName: 'Jack' })];
                case 2:
                    object1 = (_c.sent()).object;
                    return [4, storageManager
                            .collection('user')
                            .createObject({ displayName: 'Jane' })];
                case 3:
                    object2 = (_c.sent()).object;
                    return [4, storageManager.operation('executeBatch', [
                            {
                                operation: 'updateObjects',
                                collection: 'user',
                                where: { id: object1.id },
                                updates: { displayName: 'Jack 2' },
                            },
                            {
                                operation: 'updateObjects',
                                collection: 'user',
                                where: { id: object2.id },
                                updates: { displayName: 'Jane 2' },
                            },
                        ])];
                case 4:
                    _c.sent();
                    _a = expect;
                    return [4, storageManager
                            .collection('user')
                            .findOneObject({ id: object1.id })];
                case 5:
                    _b = [
                        _c.sent()
                    ];
                    return [4, storageManager
                            .collection('user')
                            .findOneObject({ id: object2.id })];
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
    }); });
    describe('flattenBatch()', function () {
        it('should flatten batches with complex creates', function () { return __awaiter(void 0, void 0, void 0, function () {
            var storageManager;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0: return [4, setupTest()];
                    case 1:
                        storageManager = (_a.sent()).storageManager;
                        expect(utils_1._flattenBatch([
                            {
                                placeholder: 'jane',
                                operation: 'createObject',
                                collection: 'user',
                                args: {
                                    displayName: 'Jane',
                                    emails: [
                                        {
                                            address: 'jane@doe.com',
                                        },
                                    ],
                                },
                            },
                            {
                                placeholder: 'joe',
                                operation: 'createObject',
                                collection: 'user',
                                args: {
                                    displayName: 'Joe',
                                },
                            },
                        ], storageManager.registry)).toEqual([
                            {
                                placeholder: 'jane',
                                operation: 'createObject',
                                collection: 'user',
                                args: {
                                    displayName: 'Jane',
                                },
                                replace: [],
                            },
                            {
                                placeholder: 'auto-gen:1',
                                operation: 'createObject',
                                collection: 'email',
                                args: {
                                    address: 'jane@doe.com',
                                },
                                replace: [
                                    {
                                        path: 'user',
                                        placeholder: 'jane',
                                    },
                                ],
                            },
                            {
                                placeholder: 'joe',
                                operation: 'createObject',
                                collection: 'user',
                                args: {
                                    displayName: 'Joe',
                                },
                                replace: [],
                            },
                        ]);
                        return [2];
                }
            });
        }); });
    });
});
//# sourceMappingURL=index.test.js.map