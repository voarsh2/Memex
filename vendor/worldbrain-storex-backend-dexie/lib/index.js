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
var __await = (this && this.__await) || function (v) { return this instanceof __await ? (this.v = v, this) : new __await(v); }
var __asyncGenerator = (this && this.__asyncGenerator) || function (thisArg, _arguments, generator) {
    if (!Symbol.asyncIterator) throw new TypeError("Symbol.asyncIterator is not defined.");
    var g = generator.apply(thisArg, _arguments || []), i, q = [];
    return i = {}, verb("next"), verb("throw"), verb("return"), i[Symbol.asyncIterator] = function () { return this; }, i;
    function verb(n) { if (g[n]) i[n] = function (v) { return new Promise(function (a, b) { q.push([n, v, a, b]) > 1 || resume(n, v); }); }; }
    function resume(n, v) { try { step(g[n](v)); } catch (e) { settle(q[0][3], e); } }
    function step(r) { r.value instanceof __await ? Promise.resolve(r.value.v).then(fulfill, reject) : settle(q[0][2], r); }
    function fulfill(value) { resume("next", value); }
    function reject(value) { resume("throw", value); }
    function settle(f, v) { if (f(v), q.shift(), q.length) resume(q[0][0], q[0][1]); }
};
var __values = (this && this.__values) || function(o) {
    var s = typeof Symbol === "function" && Symbol.iterator, m = s && o[s], i = 0;
    if (m) return m.call(o);
    if (o && typeof o.length === "number") return {
        next: function () {
            if (o && i >= o.length) o = void 0;
            return { value: o && o[i++], done: !o };
        }
    };
    throw new TypeError(s ? "Object is not iterable." : "Symbol.iterator is not defined.");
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
Object.defineProperty(exports, "__esModule", { value: true });
var dexie_1 = require("dexie");
require("dexie-mongoify");
var utils_1 = require("@worldbrain/storex/lib/utils");
var backend = require("@worldbrain/storex/lib/types/backend");
var schema_1 = require("./schema");
var errors_1 = require("@worldbrain/storex/lib/types/errors");
var utils_2 = require("./utils");
var update_ops_1 = require("./update-ops");
var object_cleaning_1 = require("./object-cleaning");
var IdentitySchemaPatcher = function (f) { return f; };
var DexieStorageBackend = (function (_super) {
    __extends(DexieStorageBackend, _super);
    function DexieStorageBackend(options) {
        var _this = _super.call(this) || this;
        _this.options = options;
        _this.features = {
            count: true,
            createWithRelationships: true,
            fullTextSearch: true,
            rawCreateObjects: true,
            executeBatch: true,
            transaction: true,
            customFields: true,
            streamObjects: true,
        };
        _this.initialized = false;
        _this.readObjectCleaner = object_cleaning_1.makeCleanerChain([
            object_cleaning_1._cleanFieldAliasesForReads,
            object_cleaning_1._makeCustomFieldCleaner({ purpose: 'read' }),
        ]);
        _this.createObjectCleaner = object_cleaning_1.makeCleanerChain([
            object_cleaning_1._makeCustomFieldCleaner({ purpose: 'create' }),
            object_cleaning_1._cleanFullTextIndexFieldsForWrite({ purpose: 'create' }),
            object_cleaning_1._cleanFieldAliasesForWrites,
        ]);
        _this.updateObjectCleaner = object_cleaning_1.makeCleanerChain([
            object_cleaning_1._makeCustomFieldCleaner({ purpose: 'update' }),
            object_cleaning_1._cleanFullTextIndexFieldsForWrite({ purpose: 'update' }),
            object_cleaning_1._cleanFieldAliasesForWrites,
        ]);
        _this.whereObjectCleaner = object_cleaning_1.makeCleanerChain([
            object_cleaning_1._makeCustomFieldCleaner({ purpose: 'query-where' }),
            object_cleaning_1._cleanFieldAliasesForWrites,
        ]);
        _this._onRegistryInitialized = function () {
            _this._validateRegistry();
            _this._initDexie();
            _this.initialized = true;
        };
        _this._initDexie = function () {
            var e_1, _a;
            _this.dexie = new dexie_1.default(_this.dbName, {
                indexedDB: _this.idbImplementation.factory,
                IDBKeyRange: _this.idbImplementation.range,
            });
            dexie_1.default.prototype['collection'] = function collection(collectionName) {
                return this.table(collectionName);
            };
            var dexieHistory = schema_1.getDexieHistory(_this.registry);
            try {
                for (var _b = __values(_this.schemaPatcher(dexieHistory)), _c = _b.next(); !_c.done; _c = _b.next()) {
                    var _d = _c.value, version = _d.dexieSchemaVersion, schema = _d.schema;
                    _this.dexie.version(version).stores(schema);
                }
            }
            catch (e_1_1) { e_1 = { error: e_1_1 }; }
            finally {
                try {
                    if (_c && !_c.done && (_a = _b.return)) _a.call(_b);
                }
                finally { if (e_1) throw e_1.error; }
            }
        };
        _this.hasStemmer = !!(options.stemmer || options.stemmerSelector);
        _this.hasCustomStemmerSelector = !!options.stemmerSelector;
        if (!options.stemmerSelector) {
            if (options.stemmer) {
                options.stemmerSelector = function () { return options.stemmer; };
            }
            else {
                options.stemmerSelector = function () { return null; };
            }
        }
        else if (options.stemmer) {
            throw new Error("You cannot pass both a 'stemmer' and a 'stemmerSelector' into DexieStorageBackend");
        }
        _this.dbName = options.dbName;
        _this.idbImplementation = options.idbImplementation || {
            factory: window.indexedDB,
            range: window['IDBKeyRange'],
        };
        _this.stemmerSelector = options.stemmerSelector;
        _this.schemaPatcher = options.schemaPatcher || IdentitySchemaPatcher;
        return _this;
    }
    Object.defineProperty(DexieStorageBackend.prototype, "dexieInstance", {
        get: function () {
            return this.dexie;
        },
        enumerable: true,
        configurable: true
    });
    DexieStorageBackend.prototype.configure = function (_a) {
        var registry = _a.registry;
        _super.prototype.configure.call(this, { registry: registry });
        registry.once('initialized', this._onRegistryInitialized);
    };
    DexieStorageBackend.prototype.supports = function (feature) {
        if (feature !== 'fullTextSearch') {
            return _super.prototype.supports.call(this, feature);
        }
        return !!this.stemmerSelector;
    };
    DexieStorageBackend.prototype._validateRegistry = function () {
        var e_2, _a, e_3, _b;
        if (!this.hasStemmer || this.hasCustomStemmerSelector) {
            return;
        }
        try {
            for (var _c = __values(Object.entries(this.registry.collections)), _d = _c.next(); !_d.done; _d = _c.next()) {
                var _e = __read(_d.value, 2), collectionName = _e[0], collectionDefinition = _e[1];
                try {
                    for (var _f = (e_3 = void 0, __values(collectionDefinition.indices || [])), _g = _f.next(); !_g.done; _g = _f.next()) {
                        var index = _g.value;
                        if (typeof index === 'string') {
                            var field = collectionDefinition.fields[index];
                            if (field.type === 'text') {
                                throw new Error("Trying to create full-text index on '" + collectionName + "." + index + "'\n                            without having supplied a stemmer to the Dexie back-end");
                            }
                        }
                    }
                }
                catch (e_3_1) { e_3 = { error: e_3_1 }; }
                finally {
                    try {
                        if (_g && !_g.done && (_b = _f.return)) _b.call(_f);
                    }
                    finally { if (e_3) throw e_3.error; }
                }
            }
        }
        catch (e_2_1) { e_2 = { error: e_2_1 }; }
        finally {
            try {
                if (_d && !_d.done && (_a = _c.return)) _a.call(_c);
            }
            finally { if (e_2) throw e_2.error; }
        }
    };
    DexieStorageBackend.prototype.migrate = function (_a) {
        var database = (_a === void 0 ? {} : _a).database;
        return __awaiter(this, void 0, void 0, function () {
            return __generator(this, function (_b) {
                if (database) {
                    throw new Error("This backend doesn't support multiple databases directly");
                }
                return [2];
            });
        });
    };
    DexieStorageBackend.prototype.cleanup = function () {
        return __awaiter(this, void 0, void 0, function () { return __generator(this, function (_a) {
            return [2];
        }); });
    };
    DexieStorageBackend.prototype.rawCreateObjects = function (collection, objects, options) {
        var _a;
        return __awaiter(this, void 0, void 0, function () {
            return __generator(this, function (_b) {
                switch (_b.label) {
                    case 0:
                        if (((_a = options) === null || _a === void 0 ? void 0 : _a.withNestedObjects) === true) {
                            throw Error('rawCreateObjects must be called withNestedObjects equal to false. (nested and complex Objects are not supported in these low level bulk creations)');
                        }
                        return [4, this.dexie.table(collection).bulkPut(objects)];
                    case 1:
                        _b.sent();
                        return [2, { objects: objects }];
                }
            });
        });
    };
    DexieStorageBackend.prototype.createObject = function (collection, object, options) {
        if (options === void 0) { options = {}; }
        return __awaiter(this, void 0, void 0, function () {
            return __generator(this, function (_a) {
                return [2, this._complexCreateObject(collection, object, __assign(__assign({}, options), { needsRawCreates: false }))];
            });
        });
    };
    DexieStorageBackend.prototype._complexCreateObject = function (collection, object, options) {
        return __awaiter(this, void 0, void 0, function () {
            var collectionDefinition, dissection, batchToExecute, batchResult;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0:
                        collectionDefinition = this._prepareOperation({
                            operationName: 'createObject',
                            collection: collection,
                        }).collectionDefinition;
                        dissection = utils_1.dissectCreateObjectOperation({ operation: 'createObject', collection: collection, args: object }, this.registry);
                        batchToExecute = utils_1.convertCreateObjectDissectionToBatch(dissection);
                        return [4, this._rawExecuteBatch(batchToExecute, {
                                needsRawCreates: true,
                            })];
                    case 1:
                        batchResult = _a.sent();
                        this._reconstructCreatedObject(object, collection, dissection, batchResult.info);
                        if (!this.options.legacyMemexCompatibility) {
                            utils_2.normalizeOptionalFields(object, collectionDefinition);
                        }
                        return [2, { object: object }];
                }
            });
        });
    };
    DexieStorageBackend.prototype._reconstructCreatedObject = function (object, collection, operationDissection, batchResultInfo) {
        return __awaiter(this, void 0, void 0, function () {
            var _a, _b, step, collectionDefiniton, pkIndex;
            var e_4, _c;
            return __generator(this, function (_d) {
                try {
                    for (_a = __values(operationDissection.objects), _b = _a.next(); !_b.done; _b = _a.next()) {
                        step = _b.value;
                        collectionDefiniton = this.registry.collections[collection];
                        pkIndex = collectionDefiniton.pkIndex;
                        utils_1.setIn(object, __spread(step.path, [pkIndex]), batchResultInfo[step.placeholder].object[pkIndex]);
                    }
                }
                catch (e_4_1) { e_4 = { error: e_4_1 }; }
                finally {
                    try {
                        if (_b && !_b.done && (_c = _a.return)) _c.call(_a);
                    }
                    finally { if (e_4) throw e_4.error; }
                }
                return [2];
            });
        });
    };
    DexieStorageBackend.prototype._rawCreateObject = function (collection, object, options) {
        if (options === void 0) { options = {}; }
        return __awaiter(this, void 0, void 0, function () {
            var collectionDefinition;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0:
                        collectionDefinition = this._prepareOperation({
                            operationName: 'createObject',
                            collection: collection,
                        }).collectionDefinition;
                        return [4, this.createObjectCleaner(object, {
                                collectionDefinition: collectionDefinition,
                                stemmerSelector: this.stemmerSelector,
                            })];
                    case 1:
                        _a.sent();
                        return [4, this.dexie.table(collection).put(object)];
                    case 2:
                        _a.sent();
                        if (!this.options.legacyMemexCompatibility) {
                            utils_2.normalizeOptionalFields(object, collectionDefinition);
                        }
                        return [2, { object: object }];
                }
            });
        });
    };
    DexieStorageBackend.prototype._findIgnoreCase = function (collection, query, findOpts) {
        if (findOpts === void 0) { findOpts = {}; }
        var _a = __read(Object.entries(query)), _b = __read(_a[0], 2), indexName = _b[0], value = _b[1], fields = _a.slice(1);
        if (fields.length) {
            throw new errors_1.UnimplementedError('Find methods with `ignoreCase` set only support querying a single field.');
        }
        if (findOpts.ignoreCase && findOpts.ignoreCase[0] !== indexName) {
            throw new errors_1.InvalidOptionsError("Specified ignoreCase field '" + findOpts.ignoreCase[0] + "' is not in filter query.");
        }
        return this.dexie
            .table(collection)
            .where(indexName)
            .equalsIgnoreCase(value);
    };
    DexieStorageBackend.prototype._rawFindObjects = function (collection, query, findOpts) {
        if (findOpts === void 0) { findOpts = {}; }
        return __awaiter(this, void 0, void 0, function () {
            var collectionDefinition, order, descendingOrder, coll, results;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0:
                        collectionDefinition = this._prepareOperation({
                            operationName: 'findObjects',
                            collection: collection,
                        }).collectionDefinition;
                        order = findOpts.order && findOpts.order.length ? findOpts.order[0] : null;
                        if (order && findOpts.order.length > 1) {
                            throw new Error('Sorting on multiple fields is not supported');
                        }
                        descendingOrder = findOpts.reverse || (order && order[1] == 'desc');
                        return [4, this.whereObjectCleaner(query, {
                                collectionDefinition: collectionDefinition,
                                stemmerSelector: this.stemmerSelector,
                            })];
                    case 1:
                        _a.sent();
                        coll = findOpts.ignoreCase && findOpts.ignoreCase.length
                            ? this._findIgnoreCase(collection, query, findOpts)
                            : this.dexie.collection(collection).find(query);
                        if (!order) return [3, 3];
                        return [4, coll.sortBy(order[0])];
                    case 2:
                        results = _a.sent();
                        if (descendingOrder) {
                            results.reverse();
                        }
                        if (findOpts.limit) {
                            results = results.slice(0, findOpts.limit);
                        }
                        return [3, 5];
                    case 3:
                        if (findOpts.skip && findOpts.skip > 0) {
                            coll = coll.offset(findOpts.skip);
                        }
                        if (findOpts.limit) {
                            coll = coll.limit(findOpts.limit);
                        }
                        return [4, coll.toArray()];
                    case 4:
                        results = _a.sent();
                        _a.label = 5;
                    case 5: return [2, results];
                }
            });
        });
    };
    DexieStorageBackend.prototype.findObjects = function (collection, query, findOpts) {
        if (findOpts === void 0) { findOpts = {}; }
        return __awaiter(this, void 0, void 0, function () {
            var collectionDefinition, results;
            var _this = this;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0:
                        collectionDefinition = this._prepareOperation({
                            operationName: 'findObjects',
                            collection: collection,
                        }).collectionDefinition;
                        return [4, this._rawFindObjects(collection, query, findOpts)];
                    case 1:
                        results = _a.sent();
                        return [4, Promise.all(results.map(function (object) { return __awaiter(_this, void 0, void 0, function () {
                                return __generator(this, function (_a) {
                                    switch (_a.label) {
                                        case 0:
                                            if (!this.options.legacyMemexCompatibility) {
                                                utils_2.normalizeOptionalFields(object, collectionDefinition);
                                            }
                                            return [4, this.readObjectCleaner(object, {
                                                    collectionDefinition: collectionDefinition,
                                                    stemmerSelector: this.stemmerSelector,
                                                })];
                                        case 1:
                                            _a.sent();
                                            return [2];
                                    }
                                });
                            }); }))];
                    case 2:
                        _a.sent();
                        return [2, results];
                }
            });
        });
    };
    DexieStorageBackend.prototype.streamObjects = function (collection) {
        return __asyncGenerator(this, arguments, function streamObjects_1() {
            var table, chunkSize, chunk, pks, pks_1, pks_1_1, pk, e_5_1;
            var e_5, _a;
            return __generator(this, function (_b) {
                switch (_b.label) {
                    case 0:
                        table = this.dexie.table(collection);
                        chunkSize = 1000;
                        chunk = 0;
                        _b.label = 1;
                    case 1: return [4, __await(table
                            .toCollection()
                            .offset(chunk * chunkSize)
                            .limit(chunkSize)
                            .primaryKeys())];
                    case 2:
                        pks = _b.sent();
                        _b.label = 3;
                    case 3:
                        _b.trys.push([3, 10, 11, 12]);
                        pks_1 = (e_5 = void 0, __values(pks)), pks_1_1 = pks_1.next();
                        _b.label = 4;
                    case 4:
                        if (!!pks_1_1.done) return [3, 9];
                        pk = pks_1_1.value;
                        return [4, __await(table.get(pk))];
                    case 5: return [4, __await.apply(void 0, [_b.sent()])];
                    case 6: return [4, _b.sent()];
                    case 7:
                        _b.sent();
                        _b.label = 8;
                    case 8:
                        pks_1_1 = pks_1.next();
                        return [3, 4];
                    case 9: return [3, 12];
                    case 10:
                        e_5_1 = _b.sent();
                        e_5 = { error: e_5_1 };
                        return [3, 12];
                    case 11:
                        try {
                            if (pks_1_1 && !pks_1_1.done && (_a = pks_1.return)) _a.call(pks_1);
                        }
                        finally { if (e_5) throw e_5.error; }
                        return [7];
                    case 12:
                        chunk++;
                        _b.label = 13;
                    case 13:
                        if (pks.length === chunkSize) return [3, 1];
                        _b.label = 14;
                    case 14: return [2];
                }
            });
        });
    };
    DexieStorageBackend.prototype.updateObjects = function (collection, where, updates, options) {
        if (options === void 0) { options = {}; }
        return __awaiter(this, void 0, void 0, function () {
            var collectionDefinition, objects, objects_1, objects_1_1, object, e_6_1;
            var e_6, _a;
            return __generator(this, function (_b) {
                switch (_b.label) {
                    case 0:
                        collectionDefinition = this._prepareOperation({
                            operationName: 'updateObjects',
                            collection: collection,
                        }).collectionDefinition;
                        return [4, this.updateObjectCleaner(updates, {
                                collectionDefinition: collectionDefinition,
                                stemmerSelector: this.stemmerSelector,
                            })];
                    case 1:
                        _b.sent();
                        return [4, this._rawFindObjects(collection, where, options)];
                    case 2:
                        objects = _b.sent();
                        _b.label = 3;
                    case 3:
                        _b.trys.push([3, 8, 9, 10]);
                        objects_1 = __values(objects), objects_1_1 = objects_1.next();
                        _b.label = 4;
                    case 4:
                        if (!!objects_1_1.done) return [3, 7];
                        object = objects_1_1.value;
                        update_ops_1._processFieldUpdates(updates, object);
                        return [4, this.dexie.table(collection).put(object)];
                    case 5:
                        _b.sent();
                        _b.label = 6;
                    case 6:
                        objects_1_1 = objects_1.next();
                        return [3, 4];
                    case 7: return [3, 10];
                    case 8:
                        e_6_1 = _b.sent();
                        e_6 = { error: e_6_1 };
                        return [3, 10];
                    case 9:
                        try {
                            if (objects_1_1 && !objects_1_1.done && (_a = objects_1.return)) _a.call(objects_1);
                        }
                        finally { if (e_6) throw e_6.error; }
                        return [7];
                    case 10: return [2];
                }
            });
        });
    };
    DexieStorageBackend.prototype.deleteObjects = function (collection, query, options) {
        if (options === void 0) { options = {}; }
        return __awaiter(this, void 0, void 0, function () {
            var collectionDefinition, deletedCount;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0:
                        collectionDefinition = this._prepareOperation({
                            operationName: 'deleteObjects',
                            collection: collection,
                        }).collectionDefinition;
                        return [4, this.whereObjectCleaner(query, {
                                collectionDefinition: collectionDefinition,
                                stemmerSelector: this.stemmerSelector,
                            })];
                    case 1:
                        _a.sent();
                        return [4, this.dexie
                                .collection(collection)
                                .remove(query)];
                    case 2:
                        deletedCount = (_a.sent()).deletedCount;
                        return [2];
                }
            });
        });
    };
    DexieStorageBackend.prototype.countObjects = function (collection, query) {
        return __awaiter(this, void 0, void 0, function () {
            return __generator(this, function (_a) {
                return [2, this.dexie.collection(collection).count(query)];
            });
        });
    };
    DexieStorageBackend.prototype.executeBatch = function (batch) {
        return __awaiter(this, void 0, void 0, function () {
            var collections, info;
            var _this = this;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0:
                        if (!batch.length) {
                            return [2, { info: {} }];
                        }
                        collections = Array.from(new Set(utils_2._flattenBatch(batch, this.registry).map(function (operation) { return operation.collection; })));
                        info = null;
                        return [4, this.transaction({ collections: collections }, function () { return __awaiter(_this, void 0, void 0, function () {
                                return __generator(this, function (_a) {
                                    switch (_a.label) {
                                        case 0: return [4, this._rawExecuteBatch(batch, {
                                                needsRawCreates: false,
                                            })];
                                        case 1:
                                            info = (_a.sent()).info;
                                            return [2];
                                    }
                                });
                            }); })];
                    case 1:
                        _a.sent();
                        return [2, { info: info }];
                }
            });
        });
    };
    DexieStorageBackend.prototype.transaction = function (options, body) {
        return __awaiter(this, void 0, void 0, function () {
            var executeBody, tables;
            var _this = this;
            return __generator(this, function (_a) {
                executeBody = function () { return __awaiter(_this, void 0, void 0, function () {
                    var _this = this;
                    return __generator(this, function (_a) {
                        return [2, body({
                                transactionOperation: function (name) {
                                    var args = [];
                                    for (var _i = 1; _i < arguments.length; _i++) {
                                        args[_i - 1] = arguments[_i];
                                    }
                                    return _this.operation.apply(_this, __spread([name], args));
                                },
                            })];
                    });
                }); };
                if (typeof navigator !== 'undefined') {
                    tables = options.collections.map(function (collection) {
                        return _this.dexie.table(collection);
                    });
                    return [2, this.dexie.transaction('rw', tables, executeBody)];
                }
                else {
                    return [2, executeBody()];
                }
                return [2];
            });
        });
    };
    DexieStorageBackend.prototype._rawExecuteBatch = function (batch, options) {
        return __awaiter(this, void 0, void 0, function () {
            var info, placeholders, batch_1, batch_1_1, operation, _a, _b, _c, path, placeholder, object, _d, e_7_1;
            var e_7, _e, e_8, _f;
            return __generator(this, function (_g) {
                switch (_g.label) {
                    case 0:
                        info = {};
                        placeholders = {};
                        _g.label = 1;
                    case 1:
                        _g.trys.push([1, 13, 14, 15]);
                        batch_1 = __values(batch), batch_1_1 = batch_1.next();
                        _g.label = 2;
                    case 2:
                        if (!!batch_1_1.done) return [3, 12];
                        operation = batch_1_1.value;
                        if (!(operation.operation === 'createObject')) return [3, 7];
                        try {
                            for (_a = (e_8 = void 0, __values(operation.replace || [])), _b = _a.next(); !_b.done; _b = _a.next()) {
                                _c = _b.value, path = _c.path, placeholder = _c.placeholder;
                                operation.args[path] =
                                    placeholders[placeholder].id;
                            }
                        }
                        catch (e_8_1) { e_8 = { error: e_8_1 }; }
                        finally {
                            try {
                                if (_b && !_b.done && (_f = _a.return)) _f.call(_a);
                            }
                            finally { if (e_8) throw e_8.error; }
                        }
                        if (!options.needsRawCreates) return [3, 4];
                        return [4, this._rawCreateObject(operation.collection, operation.args)];
                    case 3:
                        _d = _g.sent();
                        return [3, 6];
                    case 4: return [4, this._complexCreateObject(operation.collection, operation.args, { needsRawCreates: true })];
                    case 5:
                        _d = _g.sent();
                        _g.label = 6;
                    case 6:
                        object = (_d).object;
                        if (operation.placeholder) {
                            info[operation.placeholder] = { object: object };
                            placeholders[operation.placeholder] = object;
                        }
                        return [3, 11];
                    case 7:
                        if (!(operation.operation === 'updateObjects')) return [3, 9];
                        return [4, this.updateObjects(operation.collection, operation.where, operation.updates)];
                    case 8:
                        _g.sent();
                        return [3, 11];
                    case 9:
                        if (!(operation.operation === 'deleteObjects')) return [3, 11];
                        return [4, this.deleteObjects(operation.collection, operation.where)];
                    case 10:
                        _g.sent();
                        _g.label = 11;
                    case 11:
                        batch_1_1 = batch_1.next();
                        return [3, 2];
                    case 12: return [3, 15];
                    case 13:
                        e_7_1 = _g.sent();
                        e_7 = { error: e_7_1 };
                        return [3, 15];
                    case 14:
                        try {
                            if (batch_1_1 && !batch_1_1.done && (_e = batch_1.return)) _e.call(batch_1);
                        }
                        finally { if (e_7) throw e_7.error; }
                        return [7];
                    case 15: return [2, { info: info }];
                }
            });
        });
    };
    DexieStorageBackend.prototype.operation = function (name) {
        var args = [];
        for (var _i = 1; _i < arguments.length; _i++) {
            args[_i - 1] = arguments[_i];
        }
        return __awaiter(this, void 0, void 0, function () {
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0:
                        if (!this.initialized) {
                            throw new Error('Tried to use Dexie backend without calling StorageManager.finishInitialization() first');
                        }
                        return [4, _super.prototype.operation.apply(this, __spread([name], args))];
                    case 1: return [2, _a.sent()];
                }
            });
        });
    };
    DexieStorageBackend.prototype._prepareOperation = function (options) {
        var collectionDefinition = this.registry.collections[options.collection];
        if (!collectionDefinition) {
            throw new Error("Tried to do '" + options.operationName + "' operation on non-existing collection: " + options.collection);
        }
        return { collectionDefinition: collectionDefinition };
    };
    return DexieStorageBackend;
}(backend.StorageBackend));
exports.DexieStorageBackend = DexieStorageBackend;
//# sourceMappingURL=index.js.map