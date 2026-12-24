"use strict";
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
var __read = (this && this.__read) || function (o, n) {
    var m = typeof Symbol === "function" && o[Symbol.iterator];
    if (!m) return o;
    var i = m.call(o), r, ar = [], e;
    try {
        while ((n === void 0 || n-- > 0) && !(r = i.next()).done) ar.push(r.value);
    }
    catch (error) { e = { error: error }; }
    finally {
        try {
            if (r && !r.done && (m = i["return"])) m.call(i);
        }
        finally { if (e) throw e.error; }
    }
    return ar;
};
var __spread = (this && this.__spread) || function () {
    for (var ar = [], i = 0; i < arguments.length; i++) ar = ar.concat(__read(arguments[i]));
    return ar;
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
var cloneDeep_1 = __importDefault(require("lodash/cloneDeep"));
var expect = require("expect");
var storex_1 = __importDefault(require("@worldbrain/storex"));
var storex_backend_dexie_1 = require("@worldbrain/storex-backend-dexie");
var in_memory_1 = __importDefault(require("@worldbrain/storex-backend-dexie/lib/in-memory"));
var _1 = require(".");
function setupTest(options) {
    var _a, _b, _c, _d, _e, _f, _g, _h, _j, _k, _l, _m;
    return __awaiter(this, void 0, void 0, function () {
        var backend, storageManager, operations, changeWatchMiddleware;
        return __generator(this, function (_o) {
            switch (_o.label) {
                case 0:
                    backend = new storex_backend_dexie_1.DexieStorageBackend({
                        idbImplementation: in_memory_1.default(),
                        dbName: 'unittest',
                    });
                    storageManager = new storex_1.default({ backend: backend });
                    storageManager.registry.registerCollections({
                        user: {
                            version: new Date('2019-02-19'),
                            fields: (_b = (_a = options) === null || _a === void 0 ? void 0 : _a.userFields, (_b !== null && _b !== void 0 ? _b : {
                                displayName: { type: 'string' },
                            })),
                            indices: (_c = options) === null || _c === void 0 ? void 0 : _c.userIndices,
                        },
                    });
                    return [4, storageManager.finishInitialization()];
                case 1:
                    _o.sent();
                    operations = { preprocessed: [], postprocessed: [] };
                    changeWatchMiddleware = new _1.ChangeWatchMiddleware({
                        storageManager: storageManager,
                        shouldWatchCollection: (_e = (_d = options) === null || _d === void 0 ? void 0 : _d.shouldWatchCollection, (_e !== null && _e !== void 0 ? _e : (function () { return true; }))),
                        operationWatchers: (_f = options) === null || _f === void 0 ? void 0 : _f.operationWatchers,
                        getCollectionDefinition: function (collection) { return storageManager.registry.collections[collection]; },
                        preprocessOperation: (_h = (_g = options) === null || _g === void 0 ? void 0 : _g.preprocesses, (_h !== null && _h !== void 0 ? _h : true)) ? (function (event) {
                            operations.preprocessed.push(event);
                        }) : undefined,
                        postprocessOperation: (_k = (_j = options) === null || _j === void 0 ? void 0 : _j.postprocesses, (_k !== null && _k !== void 0 ? _k : true)) ? (function (event) {
                            operations.postprocessed.push(event);
                        }) : undefined
                    });
                    storageManager.setMiddleware(__spread([changeWatchMiddleware], (_m = (_l = options) === null || _l === void 0 ? void 0 : _l.extraMiddleware, (_m !== null && _m !== void 0 ? _m : []))));
                    return [2, {
                            storageManager: storageManager,
                            changeWatchMiddleware: changeWatchMiddleware,
                            popProcessedOperations: function (type) {
                                var preprocessed = operations[type];
                                operations[type] = [];
                                return preprocessed;
                            }
                        }];
            }
        });
    });
}
function executeTestCreate(storageManager, options) {
    var _a, _b, _c;
    return __awaiter(this, void 0, void 0, function () {
        var objectValues, object;
        return __generator(this, function (_d) {
            switch (_d.label) {
                case 0:
                    objectValues = (_b = (_a = options) === null || _a === void 0 ? void 0 : _a.objectValues, (_b !== null && _b !== void 0 ? _b : { displayName: 'John Doe' }));
                    return [4, storageManager
                            .collection('user')
                            .createObject(__assign(__assign({}, objectValues), { id: (_c = options) === null || _c === void 0 ? void 0 : _c.id }))];
                case 1:
                    object = (_d.sent()).object;
                    return [2, { object: object, objectValues: objectValues }];
            }
        });
    });
}
function verifiyTestCreate(storageManager, options) {
    return __awaiter(this, void 0, void 0, function () {
        var objects;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: return [4, storageManager.collection('user').findObjects({})];
                case 1:
                    objects = _a.sent();
                    expect(objects).toEqual([
                        __assign({ id: options.object.id }, options.objectValues)
                    ]);
                    return [2];
            }
        });
    });
}
function testCreateWithoutLogging(setup) {
    return __awaiter(this, void 0, void 0, function () {
        var creation;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: return [4, executeTestCreate(setup.storageManager)];
                case 1:
                    creation = _a.sent();
                    expect(setup.popProcessedOperations('preprocessed')).toEqual([]);
                    expect(setup.popProcessedOperations('postprocessed')).toEqual([]);
                    return [4, verifiyTestCreate(setup.storageManager, creation)];
                case 2:
                    _a.sent();
                    return [2];
            }
        });
    });
}
function insertTestObjects(setup, options) {
    var _a, _b;
    return __awaiter(this, void 0, void 0, function () {
        var object1, object2;
        return __generator(this, function (_c) {
            switch (_c.label) {
                case 0: return [4, setup.storageManager
                        .collection('user')
                        .createObject(((_a = options) === null || _a === void 0 ? void 0 : _a.compoundPk) ? { first: 'Joe', last: 'Doe', foo: 'Bla' } : { displayName: 'Joe' })];
                case 1:
                    object1 = (_c.sent()).object;
                    return [4, setup.storageManager
                            .collection('user')
                            .createObject(((_b = options) === null || _b === void 0 ? void 0 : _b.compoundPk) ? { first: 'Bob', last: 'Doe', foo: 'Bla' } : { displayName: 'Bob' })];
                case 2:
                    object2 = (_c.sent()).object;
                    setup.popProcessedOperations('preprocessed');
                    setup.popProcessedOperations('postprocessed');
                    return [2, { object1: object1, object2: object2 }];
            }
        });
    });
}
function expectPreProcessedOperations(setup, expected) {
    expect(setup.popProcessedOperations('preprocessed')).toEqual(expected);
}
function expectPostProcessedOperations(setup, expected) {
    expect(setup.popProcessedOperations('postprocessed')).toEqual(expected);
}
function expectProcessedOperations(setup, expected) {
    expect({
        preprocessed: setup.popProcessedOperations('preprocessed'),
        postprocessed: setup.popProcessedOperations('postprocessed'),
    }).toEqual(expected);
}
describe('ChangeWatchMiddleware', function () {
    it('should correctly report creations with auto-generated IDs', function () { return __awaiter(void 0, void 0, void 0, function () {
        var _a, storageManager, popProcessedOperations, creation, expectedPreInfo, expectedPostInfo;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0: return [4, setupTest()];
                case 1:
                    _a = _b.sent(), storageManager = _a.storageManager, popProcessedOperations = _a.popProcessedOperations;
                    return [4, executeTestCreate(storageManager)];
                case 2:
                    creation = _b.sent();
                    expectedPreInfo = {
                        changes: [
                            { type: 'create', collection: 'user', values: creation.objectValues }
                        ]
                    };
                    expectPreProcessedOperations({ popProcessedOperations: popProcessedOperations }, [
                        {
                            originalOperation: ['createObject', 'user', creation.objectValues],
                            info: expectedPreInfo
                        }
                    ]);
                    expectedPostInfo = {
                        changes: [
                            { type: 'create', collection: 'user', pk: creation.object.id, values: creation.objectValues }
                        ]
                    };
                    expectPostProcessedOperations({ popProcessedOperations: popProcessedOperations }, [
                        {
                            originalOperation: ['createObject', 'user', creation.objectValues],
                            info: expectedPostInfo
                        }
                    ]);
                    return [4, verifiyTestCreate(storageManager, creation)];
                case 3:
                    _b.sent();
                    return [2];
            }
        });
    }); });
    it('should correctly report creations with manual IDs', function () { return __awaiter(void 0, void 0, void 0, function () {
        var _a, storageManager, popProcessedOperations, creation, expectedPreInfo, expectedPostInfo;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0: return [4, setupTest()];
                case 1:
                    _a = _b.sent(), storageManager = _a.storageManager, popProcessedOperations = _a.popProcessedOperations;
                    return [4, executeTestCreate(storageManager, { id: 5 })];
                case 2:
                    creation = _b.sent();
                    expectedPreInfo = {
                        changes: [
                            { type: 'create', collection: 'user', pk: 5, values: __assign({}, creation.objectValues) }
                        ]
                    };
                    expectPreProcessedOperations({ popProcessedOperations: popProcessedOperations }, [
                        {
                            originalOperation: ['createObject', 'user', __assign(__assign({}, creation.objectValues), { id: 5 })],
                            info: expectedPreInfo
                        }
                    ]);
                    expectedPostInfo = {
                        changes: [
                            { type: 'create', collection: 'user', pk: creation.object.id, values: __assign({}, creation.objectValues) }
                        ]
                    };
                    expectPostProcessedOperations({ popProcessedOperations: popProcessedOperations }, [
                        {
                            originalOperation: ['createObject', 'user', __assign(__assign({}, creation.objectValues), { id: 5 })],
                            info: expectedPostInfo
                        }
                    ]);
                    return [4, verifiyTestCreate(storageManager, creation)];
                case 3:
                    _b.sent();
                    return [2];
            }
        });
    }); });
    it('should correctly report creations with a compound primary key', function () { return __awaiter(void 0, void 0, void 0, function () {
        var _a, storageManager, popProcessedOperations, creation;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0: return [4, setupTest({
                        userFields: {
                            first: { type: 'string' },
                            last: { type: 'string' },
                            foo: { type: 'string' },
                        },
                        userIndices: [{ field: ['first', 'last'], pk: true }, { field: 'last' }]
                    })];
                case 1:
                    _a = _b.sent(), storageManager = _a.storageManager, popProcessedOperations = _a.popProcessedOperations;
                    return [4, executeTestCreate(storageManager, { objectValues: { first: 'Bob', last: 'Doe', foo: 'Bla' } })];
                case 2:
                    creation = _b.sent();
                    expectProcessedOperations({ popProcessedOperations: popProcessedOperations }, {
                        preprocessed: [
                            {
                                originalOperation: ['createObject', 'user', __assign({}, creation.objectValues)],
                                info: {
                                    changes: [
                                        { type: 'create', collection: 'user', pk: ['Bob', 'Doe'], values: { foo: 'Bla' } }
                                    ]
                                }
                            }
                        ],
                        postprocessed: [
                            {
                                originalOperation: ['createObject', 'user', __assign({}, creation.objectValues)],
                                info: {
                                    changes: [
                                        { type: 'create', collection: 'user', pk: ['Bob', 'Doe'], values: { foo: 'Bla' } }
                                    ]
                                }
                            }
                        ],
                    });
                    return [4, verifiyTestCreate(storageManager, creation)];
                case 3:
                    _b.sent();
                    return [2];
            }
        });
    }); });
    it('should correctly report modifications by updateObject filtered by PK', function () { return __awaiter(void 0, void 0, void 0, function () {
        var _a, storageManager, popProcessedOperations, _b, object1, object2, expectedPreInfo, batch, expectedPreprocessedOperations, expectedPostInfo, _c;
        return __generator(this, function (_d) {
            switch (_d.label) {
                case 0: return [4, setupTest()];
                case 1:
                    _a = _d.sent(), storageManager = _a.storageManager, popProcessedOperations = _a.popProcessedOperations;
                    return [4, insertTestObjects({ storageManager: storageManager, popProcessedOperations: popProcessedOperations })];
                case 2:
                    _b = _d.sent(), object1 = _b.object1, object2 = _b.object2;
                    return [4, storageManager.operation('updateObject', 'user', { id: object1.id }, { displayName: 'Jon' })];
                case 3:
                    _d.sent();
                    expectedPreInfo = {
                        changes: [
                            {
                                type: 'modify', collection: 'user',
                                where: { id: object1.id },
                                updates: { displayName: 'Jon' },
                                pks: [object1.id]
                            },
                        ]
                    };
                    batch = [
                        {
                            collection: "user",
                            operation: "updateObjects",
                            placeholder: "change-0",
                            updates: {
                                displayName: "Jon",
                            },
                            where: { id: { $in: [object1.id] } },
                        },
                    ];
                    expectedPreprocessedOperations = [
                        {
                            originalOperation: ['updateObject', 'user', { id: object1.id }, { displayName: 'Jon' }],
                            modifiedOperation: ["executeBatch", batch],
                            info: expectedPreInfo
                        }
                    ];
                    expectPreProcessedOperations({ popProcessedOperations: popProcessedOperations }, expectedPreprocessedOperations);
                    expectedPostInfo = {
                        changes: [
                            {
                                type: 'modify', collection: 'user',
                                where: { id: object1.id },
                                updates: { displayName: 'Jon' },
                                pks: [object1.id]
                            },
                        ]
                    };
                    expectPostProcessedOperations({ popProcessedOperations: popProcessedOperations }, [
                        {
                            originalOperation: ['updateObject', 'user', { id: object1.id }, { displayName: 'Jon' }],
                            modifiedOperation: ["executeBatch", batch],
                            info: expectedPostInfo
                        }
                    ]);
                    _c = expect;
                    return [4, storageManager.collection('user').findObjects({})];
                case 4:
                    _c.apply(void 0, [_d.sent()]).toEqual([
                        { id: object1.id, displayName: 'Jon' },
                        { id: object2.id, displayName: 'Bob' },
                    ]);
                    return [2];
            }
        });
    }); });
    it('should correctly report updateObject by compound primary key', function () { return __awaiter(void 0, void 0, void 0, function () {
        var _a, storageManager, popProcessedOperations, _b, object1, object2, where, updates, batch;
        return __generator(this, function (_c) {
            switch (_c.label) {
                case 0: return [4, setupTest({
                        userFields: {
                            first: { type: 'string' },
                            last: { type: 'string' },
                            foo: { type: 'string' },
                        },
                        userIndices: [{ field: ['first', 'last'], pk: true }, { field: 'last' }]
                    })];
                case 1:
                    _a = _c.sent(), storageManager = _a.storageManager, popProcessedOperations = _a.popProcessedOperations;
                    return [4, insertTestObjects({ storageManager: storageManager, popProcessedOperations: popProcessedOperations }, { compoundPk: true })];
                case 2:
                    _b = _c.sent(), object1 = _b.object1, object2 = _b.object2;
                    where = {
                        first: object1.first,
                        last: object1.last,
                    };
                    updates = { foo: 'Green' };
                    return [4, storageManager.operation('updateObject', 'user', __assign({}, where), __assign({}, updates))];
                case 3:
                    _c.sent();
                    batch = [
                        {
                            collection: "user",
                            operation: "updateObjects",
                            placeholder: "change-0",
                            where: where,
                            updates: updates,
                        },
                    ];
                    expectProcessedOperations({ popProcessedOperations: popProcessedOperations }, {
                        preprocessed: [
                            {
                                originalOperation: ['updateObject', 'user', where, updates],
                                modifiedOperation: ['executeBatch', batch],
                                info: {
                                    changes: [
                                        { type: 'modify', collection: 'user', pks: [['Joe', 'Doe']], where: where, updates: updates }
                                    ]
                                }
                            }
                        ],
                        postprocessed: [
                            {
                                originalOperation: ['updateObject', 'user', where, updates],
                                modifiedOperation: ['executeBatch', batch],
                                info: {
                                    changes: [
                                        { type: 'modify', collection: 'user', pks: [['Joe', 'Doe']], where: where, updates: updates }
                                    ]
                                }
                            }
                        ],
                    });
                    return [2];
            }
        });
    }); });
    it('should correctly report modifications by updateObjects filtered by PK', function () { return __awaiter(void 0, void 0, void 0, function () {
        var _a, storageManager, popProcessedOperations, _b, object1, object2, expectedPreInfo, batch, expectedPostInfo, _c;
        return __generator(this, function (_d) {
            switch (_d.label) {
                case 0: return [4, setupTest()];
                case 1:
                    _a = _d.sent(), storageManager = _a.storageManager, popProcessedOperations = _a.popProcessedOperations;
                    return [4, insertTestObjects({ storageManager: storageManager, popProcessedOperations: popProcessedOperations })];
                case 2:
                    _b = _d.sent(), object1 = _b.object1, object2 = _b.object2;
                    return [4, storageManager.operation('updateObjects', 'user', { id: object1.id }, { displayName: 'Jon' })];
                case 3:
                    _d.sent();
                    expectedPreInfo = {
                        changes: [
                            {
                                type: 'modify', collection: 'user',
                                where: { id: object1.id },
                                updates: { displayName: 'Jon' },
                                pks: [object1.id]
                            },
                        ]
                    };
                    batch = [
                        {
                            collection: "user",
                            operation: "updateObjects",
                            placeholder: "change-0",
                            updates: {
                                displayName: "Jon",
                            },
                            where: { id: { $in: [object1.id] } },
                        },
                    ];
                    expectPreProcessedOperations({ popProcessedOperations: popProcessedOperations }, [
                        {
                            originalOperation: ['updateObjects', 'user', { id: object1.id }, { displayName: 'Jon' }],
                            modifiedOperation: ["executeBatch", batch],
                            info: expectedPreInfo
                        }
                    ]);
                    expectedPostInfo = {
                        changes: [
                            {
                                type: 'modify', collection: 'user',
                                where: { id: object1.id },
                                updates: { displayName: 'Jon' },
                                pks: [object1.id]
                            },
                        ]
                    };
                    expectPostProcessedOperations({ popProcessedOperations: popProcessedOperations }, [
                        {
                            originalOperation: ['updateObjects', 'user', { id: object1.id }, { displayName: 'Jon' }],
                            modifiedOperation: ["executeBatch", batch],
                            info: expectedPostInfo
                        }
                    ]);
                    _c = expect;
                    return [4, storageManager.collection('user').findObjects({})];
                case 4:
                    _c.apply(void 0, [_d.sent()]).toEqual([
                        { id: object1.id, displayName: 'Jon' },
                        { id: object2.id, displayName: 'Bob' },
                    ]);
                    return [2];
            }
        });
    }); });
    it('should correctly report modifications by updateObjects filtered by other fields', function () { return __awaiter(void 0, void 0, void 0, function () {
        var _a, storageManager, popProcessedOperations, _b, object1, object2, expectedPreInfo, batch, expectedPostInfo, _c;
        return __generator(this, function (_d) {
            switch (_d.label) {
                case 0: return [4, setupTest({ userIndices: [] })];
                case 1:
                    _a = _d.sent(), storageManager = _a.storageManager, popProcessedOperations = _a.popProcessedOperations;
                    return [4, insertTestObjects({ storageManager: storageManager, popProcessedOperations: popProcessedOperations })];
                case 2:
                    _b = _d.sent(), object1 = _b.object1, object2 = _b.object2;
                    return [4, storageManager.operation('updateObjects', 'user', { displayName: 'Joe' }, { displayName: 'Jon' })];
                case 3:
                    _d.sent();
                    expectedPreInfo = {
                        changes: [
                            {
                                type: 'modify', collection: 'user',
                                where: { displayName: 'Joe' },
                                updates: { displayName: 'Jon' },
                                pks: [object1.id]
                            },
                        ]
                    };
                    batch = [
                        {
                            collection: "user",
                            operation: "updateObjects",
                            placeholder: "change-0",
                            updates: {
                                displayName: "Jon",
                            },
                            where: { id: { $in: [object1.id] } },
                        },
                    ];
                    expectPreProcessedOperations({ popProcessedOperations: popProcessedOperations }, [
                        {
                            originalOperation: ['updateObjects', 'user', { displayName: 'Joe' }, { displayName: 'Jon' }],
                            modifiedOperation: ["executeBatch", batch],
                            info: expectedPreInfo
                        }
                    ]);
                    expectedPostInfo = {
                        changes: [
                            {
                                type: 'modify', collection: 'user',
                                where: { displayName: 'Joe' },
                                updates: { displayName: 'Jon' },
                                pks: [object1.id]
                            },
                        ]
                    };
                    expectPostProcessedOperations({ popProcessedOperations: popProcessedOperations }, [
                        {
                            originalOperation: ['updateObjects', 'user', { displayName: 'Joe' }, { displayName: 'Jon' }],
                            modifiedOperation: ["executeBatch", batch],
                            info: expectedPostInfo
                        }
                    ]);
                    _c = expect;
                    return [4, storageManager.collection('user').findObjects({})];
                case 4:
                    _c.apply(void 0, [_d.sent()]).toEqual([
                        { id: object1.id, displayName: 'Jon' },
                        { id: object2.id, displayName: 'Bob' },
                    ]);
                    return [2];
            }
        });
    }); });
    it('should correctly report updateObjects for collections with compound primary key', function () { return __awaiter(void 0, void 0, void 0, function () {
        var _a, storageManager, popProcessedOperations, _b, object1, object2, where, updates, batch;
        return __generator(this, function (_c) {
            switch (_c.label) {
                case 0: return [4, setupTest({
                        userFields: {
                            first: { type: 'string' },
                            last: { type: 'string' },
                            foo: { type: 'string' },
                        },
                        userIndices: [{ field: ['first', 'last'], pk: true }, { field: 'last' }]
                    })];
                case 1:
                    _a = _c.sent(), storageManager = _a.storageManager, popProcessedOperations = _a.popProcessedOperations;
                    return [4, insertTestObjects({ storageManager: storageManager, popProcessedOperations: popProcessedOperations }, { compoundPk: true })];
                case 2:
                    _b = _c.sent(), object1 = _b.object1, object2 = _b.object2;
                    where = {
                        last: object1.last,
                    };
                    updates = { foo: 'Green' };
                    return [4, storageManager.operation('updateObjects', 'user', __assign({}, where), __assign({}, updates))];
                case 3:
                    _c.sent();
                    batch = [
                        {
                            collection: "user",
                            operation: "updateObjects",
                            placeholder: "change-0",
                            where: __assign(__assign({}, where), { first: 'Bob' }),
                            updates: updates,
                        },
                        {
                            collection: "user",
                            operation: "updateObjects",
                            placeholder: "change-1",
                            where: __assign(__assign({}, where), { first: 'Joe' }),
                            updates: updates,
                        },
                    ];
                    expectProcessedOperations({ popProcessedOperations: popProcessedOperations }, {
                        preprocessed: [
                            {
                                originalOperation: ['updateObjects', 'user', where, updates],
                                modifiedOperation: ['executeBatch', batch],
                                info: {
                                    changes: [
                                        { type: 'modify', collection: 'user', pks: [['Bob', 'Doe'], ['Joe', 'Doe']], where: where, updates: updates }
                                    ]
                                }
                            }
                        ],
                        postprocessed: [
                            {
                                originalOperation: ['updateObjects', 'user', where, updates],
                                modifiedOperation: ['executeBatch', batch],
                                info: {
                                    changes: [
                                        { type: 'modify', collection: 'user', pks: [['Bob', 'Doe'], ['Joe', 'Doe']], where: where, updates: updates }
                                    ]
                                }
                            }
                        ],
                    });
                    return [2];
            }
        });
    }); });
    it('should correctly report deletions by deleteObject filtered by PK', function () { return __awaiter(void 0, void 0, void 0, function () {
        var _a, storageManager, popProcessedOperations, _b, object1, object2, expectedPreInfo, batch, expectedPostInfo, _c;
        return __generator(this, function (_d) {
            switch (_d.label) {
                case 0: return [4, setupTest()];
                case 1:
                    _a = _d.sent(), storageManager = _a.storageManager, popProcessedOperations = _a.popProcessedOperations;
                    return [4, insertTestObjects({ storageManager: storageManager, popProcessedOperations: popProcessedOperations })];
                case 2:
                    _b = _d.sent(), object1 = _b.object1, object2 = _b.object2;
                    return [4, storageManager.operation('deleteObject', 'user', { id: object1.id })];
                case 3:
                    _d.sent();
                    expectedPreInfo = {
                        changes: [
                            {
                                type: 'delete', collection: 'user',
                                where: { id: object1.id },
                                pks: [object1.id]
                            },
                        ]
                    };
                    batch = [
                        {
                            collection: "user",
                            operation: "deleteObjects",
                            placeholder: "change-0",
                            where: { id: { $in: [object1.id] } },
                        },
                    ];
                    expectPreProcessedOperations({ popProcessedOperations: popProcessedOperations }, [
                        {
                            originalOperation: ['deleteObject', 'user', { id: object1.id }],
                            modifiedOperation: ["executeBatch", batch],
                            info: expectedPreInfo
                        }
                    ]);
                    expectedPostInfo = {
                        changes: [
                            {
                                type: 'delete', collection: 'user',
                                where: { id: object1.id },
                                pks: [object1.id]
                            },
                        ]
                    };
                    expectPostProcessedOperations({ popProcessedOperations: popProcessedOperations }, [
                        {
                            originalOperation: ['deleteObject', 'user', { id: object1.id }],
                            modifiedOperation: ["executeBatch", batch],
                            info: expectedPostInfo
                        }
                    ]);
                    _c = expect;
                    return [4, storageManager.collection('user').findObjects({})];
                case 4:
                    _c.apply(void 0, [_d.sent()]).toEqual([
                        { id: object2.id, displayName: 'Bob' },
                    ]);
                    return [2];
            }
        });
    }); });
    it('should correctly report deletions by deleteObjects filtered by PK', function () { return __awaiter(void 0, void 0, void 0, function () {
        var _a, storageManager, popProcessedOperations, _b, object1, object2, expectedPreInfo, batch, expectedPostInfo, _c;
        return __generator(this, function (_d) {
            switch (_d.label) {
                case 0: return [4, setupTest()];
                case 1:
                    _a = _d.sent(), storageManager = _a.storageManager, popProcessedOperations = _a.popProcessedOperations;
                    return [4, insertTestObjects({ storageManager: storageManager, popProcessedOperations: popProcessedOperations })];
                case 2:
                    _b = _d.sent(), object1 = _b.object1, object2 = _b.object2;
                    return [4, storageManager.operation('deleteObjects', 'user', { id: object1.id })];
                case 3:
                    _d.sent();
                    expectedPreInfo = {
                        changes: [
                            {
                                type: 'delete', collection: 'user',
                                where: { id: object1.id },
                                pks: [object1.id]
                            },
                        ]
                    };
                    batch = [
                        {
                            collection: "user",
                            operation: "deleteObjects",
                            placeholder: "change-0",
                            where: { id: { $in: [object1.id] } },
                        },
                    ];
                    expectPreProcessedOperations({ popProcessedOperations: popProcessedOperations }, [
                        {
                            originalOperation: ['deleteObjects', 'user', { id: object1.id }],
                            modifiedOperation: ["executeBatch", batch],
                            info: expectedPreInfo
                        }
                    ]);
                    expectedPostInfo = {
                        changes: [
                            {
                                type: 'delete', collection: 'user',
                                where: { id: object1.id },
                                pks: [object1.id]
                            },
                        ]
                    };
                    expectPostProcessedOperations({ popProcessedOperations: popProcessedOperations }, [
                        {
                            originalOperation: ['deleteObjects', 'user', { id: object1.id }],
                            modifiedOperation: ["executeBatch", batch],
                            info: expectedPostInfo
                        }
                    ]);
                    _c = expect;
                    return [4, storageManager.collection('user').findObjects({})];
                case 4:
                    _c.apply(void 0, [_d.sent()]).toEqual([
                        { id: object2.id, displayName: 'Bob' },
                    ]);
                    return [2];
            }
        });
    }); });
    it('should correctly report deletions by deleteObjects filtered by other fields', function () { return __awaiter(void 0, void 0, void 0, function () {
        var _a, storageManager, popProcessedOperations, _b, object1, object2, expectedPreInfo, batch, expectedPostInfo, _c;
        return __generator(this, function (_d) {
            switch (_d.label) {
                case 0: return [4, setupTest()];
                case 1:
                    _a = _d.sent(), storageManager = _a.storageManager, popProcessedOperations = _a.popProcessedOperations;
                    return [4, insertTestObjects({ storageManager: storageManager, popProcessedOperations: popProcessedOperations })];
                case 2:
                    _b = _d.sent(), object1 = _b.object1, object2 = _b.object2;
                    return [4, storageManager.operation('deleteObjects', 'user', { displayName: 'Joe' })];
                case 3:
                    _d.sent();
                    expectedPreInfo = {
                        changes: [
                            {
                                type: 'delete', collection: 'user',
                                where: { displayName: 'Joe' },
                                pks: [object1.id]
                            },
                        ]
                    };
                    batch = [
                        {
                            collection: "user",
                            operation: "deleteObjects",
                            placeholder: "change-0",
                            where: { id: { $in: [object1.id] } },
                        },
                    ];
                    expectPreProcessedOperations({ popProcessedOperations: popProcessedOperations }, [
                        {
                            originalOperation: ['deleteObjects', 'user', { displayName: 'Joe' }],
                            modifiedOperation: ["executeBatch", batch],
                            info: expectedPreInfo
                        }
                    ]);
                    expectedPostInfo = {
                        changes: [
                            {
                                type: 'delete', collection: 'user',
                                where: { displayName: 'Joe' },
                                pks: [object1.id]
                            },
                        ]
                    };
                    expectPostProcessedOperations({ popProcessedOperations: popProcessedOperations }, [
                        {
                            originalOperation: ['deleteObjects', 'user', { displayName: 'Joe' }],
                            modifiedOperation: ["executeBatch", batch],
                            info: expectedPostInfo
                        }
                    ]);
                    _c = expect;
                    return [4, storageManager.collection('user').findObjects({})];
                case 4:
                    _c.apply(void 0, [_d.sent()]).toEqual([
                        { id: object2.id, displayName: 'Bob' },
                    ]);
                    return [2];
            }
        });
    }); });
    it('should correctly report changes through batch operations', function () { return __awaiter(void 0, void 0, void 0, function () {
        var _a, storageManager, popProcessedOperations, _b, object1, object2, batch, batchResult, expectedPreInfo, expectedPostInfo, _c;
        return __generator(this, function (_d) {
            switch (_d.label) {
                case 0: return [4, setupTest()];
                case 1:
                    _a = _d.sent(), storageManager = _a.storageManager, popProcessedOperations = _a.popProcessedOperations;
                    return [4, insertTestObjects({ storageManager: storageManager, popProcessedOperations: popProcessedOperations })];
                case 2:
                    _b = _d.sent(), object1 = _b.object1, object2 = _b.object2;
                    batch = [
                        {
                            placeholder: 'jane',
                            operation: 'createObject',
                            collection: 'user',
                            args: {
                                displayName: 'Jane'
                            }
                        },
                        { operation: 'updateObjects', collection: 'user', where: { id: object1.id }, updates: { displayName: 'Jack' } },
                        { operation: 'deleteObjects', collection: 'user', where: { id: object2.id } },
                    ];
                    return [4, storageManager.operation('executeBatch', cloneDeep_1.default(batch))];
                case 3:
                    batchResult = _d.sent();
                    expectedPreInfo = {
                        changes: [
                            { type: 'create', collection: 'user', values: { displayName: 'Jane' } },
                            { type: 'modify', collection: 'user', where: batch[1].where, updates: batch[1].updates, pks: [object1.id] },
                            { type: 'delete', collection: 'user', where: batch[2].where, pks: [object2.id] },
                        ]
                    };
                    expectPreProcessedOperations({ popProcessedOperations: popProcessedOperations }, [
                        {
                            originalOperation: ['executeBatch', batch],
                            info: expectedPreInfo
                        }
                    ]);
                    expectedPostInfo = {
                        changes: [
                            { type: 'create', collection: 'user', pk: batchResult.info.jane.object.id, values: { displayName: 'Jane' } },
                            { type: 'modify', collection: 'user', where: batch[1].where, updates: batch[1].updates, pks: [object1.id] },
                            { type: 'delete', collection: 'user', where: batch[2].where, pks: [object2.id] },
                        ]
                    };
                    expectPostProcessedOperations({ popProcessedOperations: popProcessedOperations }, [
                        {
                            originalOperation: ['executeBatch', batch],
                            info: expectedPostInfo
                        }
                    ]);
                    _c = expect;
                    return [4, storageManager.collection('user').findObjects({})];
                case 4:
                    _c.apply(void 0, [_d.sent()]).toEqual([
                        { id: object1.id, displayName: 'Jack' },
                        { id: batchResult.info.jane.object.id, displayName: 'Jane' }
                    ]);
                    return [2];
            }
        });
    }); });
    it('should correctly report deleteObjects for collections with compound primary key', function () { return __awaiter(void 0, void 0, void 0, function () {
        var _a, storageManager, popProcessedOperations, _b, object1, object2, where, batch;
        return __generator(this, function (_c) {
            switch (_c.label) {
                case 0: return [4, setupTest({
                        userFields: {
                            first: { type: 'string' },
                            last: { type: 'string' },
                            foo: { type: 'string' },
                        },
                        userIndices: [{ field: ['first', 'last'], pk: true }, { field: 'last' }]
                    })];
                case 1:
                    _a = _c.sent(), storageManager = _a.storageManager, popProcessedOperations = _a.popProcessedOperations;
                    return [4, insertTestObjects({ storageManager: storageManager, popProcessedOperations: popProcessedOperations }, { compoundPk: true })];
                case 2:
                    _b = _c.sent(), object1 = _b.object1, object2 = _b.object2;
                    where = {
                        last: object1.last,
                    };
                    return [4, storageManager.operation('deleteObjects', 'user', __assign({}, where))];
                case 3:
                    _c.sent();
                    batch = [
                        {
                            collection: "user",
                            operation: "deleteObjects",
                            placeholder: "change-0",
                            where: __assign(__assign({}, where), { first: 'Bob' }),
                        },
                        {
                            collection: "user",
                            operation: "deleteObjects",
                            placeholder: "change-1",
                            where: __assign(__assign({}, where), { first: 'Joe' }),
                        },
                    ];
                    expectProcessedOperations({ popProcessedOperations: popProcessedOperations }, {
                        preprocessed: [
                            {
                                originalOperation: ['deleteObjects', 'user', where],
                                modifiedOperation: ['executeBatch', batch],
                                info: {
                                    changes: [
                                        { type: 'delete', collection: 'user', pks: [['Bob', 'Doe'], ['Joe', 'Doe']], where: where }
                                    ]
                                }
                            }
                        ],
                        postprocessed: [
                            {
                                originalOperation: ['deleteObjects', 'user', where],
                                modifiedOperation: ['executeBatch', batch],
                                info: {
                                    changes: [
                                        { type: 'delete', collection: 'user', pks: [['Bob', 'Doe'], ['Joe', 'Doe']], where: where }
                                    ]
                                }
                            }
                        ],
                    });
                    return [2];
            }
        });
    }); });
    it('should let operations through if not enabled', function () { return __awaiter(void 0, void 0, void 0, function () {
        var setup;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: return [4, setupTest()];
                case 1:
                    setup = _a.sent();
                    setup.changeWatchMiddleware.enabled = false;
                    return [4, testCreateWithoutLogging(setup)];
                case 2:
                    _a.sent();
                    return [2];
            }
        });
    }); });
    it('should let operations through for which there are no watchers', function () { return __awaiter(void 0, void 0, void 0, function () {
        var setup;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: return [4, setupTest({
                        operationWatchers: {}
                    })];
                case 1:
                    setup = _a.sent();
                    return [4, testCreateWithoutLogging(setup)];
                case 2:
                    _a.sent();
                    return [2];
            }
        });
    }); });
    it('should let operations through if not passed a preprocessor', function () { return __awaiter(void 0, void 0, void 0, function () {
        var setup;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: return [4, setupTest({
                        preprocesses: false,
                        postprocesses: false,
                    })];
                case 1:
                    setup = _a.sent();
                    return [4, testCreateWithoutLogging(setup)];
                case 2:
                    _a.sent();
                    return [2];
            }
        });
    }); });
    it('should correctly pass down change information to next middleware', function () { return __awaiter(void 0, void 0, void 0, function () {
        var calls, _a, storageManager, popProcessedOperations, object1, expected;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    calls = [];
                    return [4, setupTest({
                            extraMiddleware: [{
                                    process: function (context) {
                                        calls.push({ extraData: context.extraData });
                                        return context.next.process({ operation: context.operation });
                                    }
                                }]
                        })];
                case 1:
                    _a = _b.sent(), storageManager = _a.storageManager, popProcessedOperations = _a.popProcessedOperations;
                    return [4, insertTestObjects({ storageManager: storageManager, popProcessedOperations: popProcessedOperations })];
                case 2:
                    object1 = (_b.sent()).object1;
                    return [4, storageManager.operation('deleteObjects', 'user', { displayName: 'Joe' })];
                case 3:
                    _b.sent();
                    expected = [
                        {
                            extraData: {
                                changeInfo: {
                                    changes: [
                                        {
                                            type: 'create',
                                            collection: 'user',
                                            values: {
                                                displayName: 'Joe',
                                            }
                                        }
                                    ]
                                }
                            }
                        },
                        {
                            extraData: {
                                changeInfo: {
                                    changes: [
                                        {
                                            type: 'create',
                                            collection: 'user',
                                            values: {
                                                displayName: 'Bob',
                                            }
                                        }
                                    ]
                                }
                            }
                        },
                        {
                            extraData: {
                                changeInfo: {
                                    changes: []
                                }
                            },
                        },
                        {
                            extraData: {
                                changeInfo: {
                                    changes: [
                                        {
                                            type: 'delete',
                                            collection: 'user',
                                            where: { displayName: 'Joe' },
                                            pks: [object1.id]
                                        }
                                    ]
                                }
                            }
                        },
                    ];
                    expect(calls).toEqual(expected);
                    return [2];
            }
        });
    }); });
});
//# sourceMappingURL=index.test.js.map