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
var __spread = (this && this.__spread) || function () {
    for (var ar = [], i = 0; i < arguments.length; i++) ar = ar.concat(__read(arguments[i]));
    return ar;
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
var every_1 = __importDefault(require("lodash/every"));
var utils_1 = require("@worldbrain/storex/lib/utils");
var createObject = {
    getInfoBeforeExecution: function (context) {
        var operation = context.operation;
        var _a = __read(operation, 3), _ = _a[0], collection = _a[1], values = _a[2];
        var pk = utils_1.getObjectPk(values, collection, context.storageManager.registry);
        var hasPk = !!pk && (pk instanceof Array ? every_1.default(pk) : true);
        var change = __assign({ type: 'create', collection: collection, values: utils_1.getObjectWithoutPk(values, collection, context.storageManager.registry) }, (hasPk ? { pk: pk } : {}));
        return {
            changes: [change]
        };
    },
    getInfoAfterExecution: function (context) {
        var operation = context.operation;
        var _a = __read(operation, 2), _ = _a[0], collection = _a[1];
        var change = {
            type: 'create',
            collection: operation[1],
            pk: utils_1.getObjectPk(context.result.object, collection, context.storageManager.registry),
            values: utils_1.getObjectWithoutPk(operation[2], collection, context.storageManager.registry),
        };
        return {
            changes: [change]
        };
    },
};
var updateObject = {
    getInfoBeforeExecution: function (context) {
        return __awaiter(this, void 0, void 0, function () {
            var operation, collection, affectedObjects, change;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0:
                        operation = context.operation;
                        collection = operation[1];
                        return [4, _findObjectsInvolvedInFilteredOperation(operation, context.storageManager)];
                    case 1:
                        affectedObjects = _a.sent();
                        change = {
                            type: 'modify',
                            collection: operation[1],
                            where: operation[2],
                            updates: operation[3],
                            pks: affectedObjects.map(function (object) { return utils_1.getObjectPk(object, collection, context.storageManager.registry); }),
                        };
                        return [2, {
                                changes: [
                                    change
                                ]
                            }];
                }
            });
        });
    },
    transformOperation: function (context) {
        return __awaiter(this, void 0, void 0, function () {
            var batch, index, _a, _b, change, collectionDefinition, _c, _d, pk;
            var e_1, _e, _f, e_2, _g;
            return __generator(this, function (_h) {
                batch = [];
                index = -1;
                try {
                    for (_a = __values(context.info.changes), _b = _a.next(); !_b.done; _b = _a.next()) {
                        change = _b.value;
                        if (change.type !== 'modify') {
                            throw new Error('Something weird happened in updateObject change watcher during operation transform');
                        }
                        collectionDefinition = context.storageManager.registry.collections[change.collection];
                        if (typeof collectionDefinition.pkIndex === 'string') {
                            index += 1;
                            batch.push({
                                placeholder: "change-" + index,
                                operation: 'updateObjects',
                                collection: change.collection,
                                where: (_f = {}, _f[collectionDefinition.pkIndex] = { $in: change.pks }, _f),
                                updates: change.updates
                            });
                        }
                        else {
                            try {
                                for (_c = (e_2 = void 0, __values(change.pks)), _d = _c.next(); !_d.done; _d = _c.next()) {
                                    pk = _d.value;
                                    index += 1;
                                    batch.push({
                                        placeholder: "change-" + index,
                                        operation: 'updateObjects',
                                        collection: change.collection,
                                        where: _getChangeWhere(pk, collectionDefinition),
                                        updates: change.updates
                                    });
                                }
                            }
                            catch (e_2_1) { e_2 = { error: e_2_1 }; }
                            finally {
                                try {
                                    if (_d && !_d.done && (_g = _c.return)) _g.call(_c);
                                }
                                finally { if (e_2) throw e_2.error; }
                            }
                        }
                    }
                }
                catch (e_1_1) { e_1 = { error: e_1_1 }; }
                finally {
                    try {
                        if (_b && !_b.done && (_e = _a.return)) _e.call(_a);
                    }
                    finally { if (e_1) throw e_1.error; }
                }
                return [2, ['executeBatch', batch]];
            });
        });
    },
    getInfoAfterExecution: function (context) {
        return __awaiter(this, void 0, void 0, function () {
            var operation, collection, preInfoChange, change;
            return __generator(this, function (_a) {
                operation = context.operation;
                collection = operation[1];
                preInfoChange = context.preInfo.changes[0];
                if (preInfoChange.type !== 'modify') {
                    throw new Error('Something weird happened in updateObject change watcher');
                }
                change = {
                    type: 'modify',
                    collection: collection,
                    where: operation[2],
                    updates: operation[3],
                    pks: preInfoChange.pks,
                };
                return [2, {
                        changes: [
                            change
                        ]
                    }];
            });
        });
    },
};
var deleteObject = {
    getInfoBeforeExecution: function (context) {
        return __awaiter(this, void 0, void 0, function () {
            var operation, collection, affectedObjects, change;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0:
                        operation = context.operation;
                        collection = operation[1];
                        return [4, _findObjectsInvolvedInFilteredOperation(operation, context.storageManager)];
                    case 1:
                        affectedObjects = _a.sent();
                        change = {
                            type: 'delete',
                            collection: operation[1],
                            where: operation[2],
                            pks: affectedObjects.map(function (object) { return utils_1.getObjectPk(object, collection, context.storageManager.registry); }),
                        };
                        return [2, {
                                changes: [change]
                            }];
                }
            });
        });
    },
    transformOperation: function (context) {
        return __awaiter(this, void 0, void 0, function () {
            var batch, index, _a, _b, change, collectionDefinition, _c, _d, pk;
            var e_3, _e, _f, e_4, _g;
            return __generator(this, function (_h) {
                batch = [];
                index = -1;
                try {
                    for (_a = __values(context.info.changes), _b = _a.next(); !_b.done; _b = _a.next()) {
                        change = _b.value;
                        if (change.type !== 'delete') {
                            throw new Error('Something weird happened in updateObject change watcher during operation transform');
                        }
                        collectionDefinition = context.storageManager.registry.collections[change.collection];
                        if (typeof collectionDefinition.pkIndex === 'string') {
                            index += 1;
                            batch.push({
                                placeholder: "change-" + index,
                                operation: 'deleteObjects',
                                collection: change.collection,
                                where: (_f = {}, _f[collectionDefinition.pkIndex] = { $in: change.pks }, _f),
                            });
                        }
                        else {
                            try {
                                for (_c = (e_4 = void 0, __values(change.pks)), _d = _c.next(); !_d.done; _d = _c.next()) {
                                    pk = _d.value;
                                    index += 1;
                                    batch.push({
                                        placeholder: "change-" + index,
                                        operation: 'deleteObjects',
                                        collection: change.collection,
                                        where: _getChangeWhere(pk, collectionDefinition),
                                    });
                                }
                            }
                            catch (e_4_1) { e_4 = { error: e_4_1 }; }
                            finally {
                                try {
                                    if (_d && !_d.done && (_g = _c.return)) _g.call(_c);
                                }
                                finally { if (e_4) throw e_4.error; }
                            }
                        }
                    }
                }
                catch (e_3_1) { e_3 = { error: e_3_1 }; }
                finally {
                    try {
                        if (_b && !_b.done && (_e = _a.return)) _e.call(_a);
                    }
                    finally { if (e_3) throw e_3.error; }
                }
                return [2, ['executeBatch', batch]];
            });
        });
    },
    getInfoAfterExecution: function (context) {
        return __awaiter(this, void 0, void 0, function () {
            var operation, collection, preInfoChange, change;
            return __generator(this, function (_a) {
                operation = context.operation;
                collection = operation[1];
                preInfoChange = context.preInfo.changes[0];
                if (preInfoChange.type !== 'delete') {
                    throw new Error('Something weird happened in updateObject change watcher');
                }
                change = {
                    type: 'delete',
                    collection: collection,
                    where: operation[2],
                    pks: preInfoChange.pks,
                };
                return [2, {
                        changes: [
                            change
                        ]
                    }];
            });
        });
    },
};
var executeBatch = {
    getInfoBeforeExecution: function (context) {
        return __awaiter(this, void 0, void 0, function () {
            var batch, changes, appendInfo, batch_1, batch_1_1, batchOperation, _a, _b, _c, e_5_1;
            var e_5, _d;
            return __generator(this, function (_e) {
                switch (_e.label) {
                    case 0:
                        batch = context.operation[1];
                        changes = [];
                        appendInfo = function (info) {
                            changes.push.apply(changes, __spread(info.changes));
                        };
                        _e.label = 1;
                    case 1:
                        _e.trys.push([1, 11, 12, 13]);
                        batch_1 = __values(batch), batch_1_1 = batch_1.next();
                        _e.label = 2;
                    case 2:
                        if (!!batch_1_1.done) return [3, 10];
                        batchOperation = batch_1_1.value;
                        if (!batchOperation.placeholder && batchOperation.operation === 'createObject') {
                            throw new Error("ChangeWatchMiddleware cannot handle executeBatch createObject operations without placeholders");
                        }
                        if (!(batchOperation.operation === 'createObject')) return [3, 4];
                        _a = appendInfo;
                        return [4, createObject.getInfoBeforeExecution({
                                operation: ['createObject', batchOperation.collection, batchOperation.args],
                                storageManager: context.storageManager,
                            })];
                    case 3:
                        _a.apply(void 0, [_e.sent()]);
                        return [3, 9];
                    case 4:
                        if (!(batchOperation.operation === 'updateObjects')) return [3, 6];
                        _b = appendInfo;
                        return [4, updateObject.getInfoBeforeExecution({
                                operation: ['updateObjects', batchOperation.collection, batchOperation.where, batchOperation.updates],
                                storageManager: context.storageManager
                            })];
                    case 5:
                        _b.apply(void 0, [_e.sent()]);
                        return [3, 9];
                    case 6:
                        if (!(batchOperation.operation === 'deleteObjects')) return [3, 8];
                        _c = appendInfo;
                        return [4, deleteObject.getInfoBeforeExecution({
                                operation: ['deleteObjects', batchOperation.collection, batchOperation.where],
                                storageManager: context.storageManager,
                            })];
                    case 7:
                        _c.apply(void 0, [_e.sent()]);
                        return [3, 9];
                    case 8: throw new Error("Change watcher middleware encountered unknown batch operation: " + batchOperation.operation);
                    case 9:
                        batch_1_1 = batch_1.next();
                        return [3, 2];
                    case 10: return [3, 13];
                    case 11:
                        e_5_1 = _e.sent();
                        e_5 = { error: e_5_1 };
                        return [3, 13];
                    case 12:
                        try {
                            if (batch_1_1 && !batch_1_1.done && (_d = batch_1.return)) _d.call(batch_1);
                        }
                        finally { if (e_5) throw e_5.error; }
                        return [7];
                    case 13: return [2, {
                            changes: changes
                        }];
                }
            });
        });
    },
    getInfoAfterExecution: function (context) {
        return __awaiter(this, void 0, void 0, function () {
            var batch, changes, appendInfo, index, batch_2, batch_2_1, batchOperation, _a, _b, _c, e_6_1;
            var e_6, _d;
            return __generator(this, function (_e) {
                switch (_e.label) {
                    case 0:
                        batch = context.operation[1];
                        changes = [];
                        appendInfo = function (info) {
                            changes.push.apply(changes, __spread(info.changes));
                        };
                        index = -1;
                        _e.label = 1;
                    case 1:
                        _e.trys.push([1, 11, 12, 13]);
                        batch_2 = __values(batch), batch_2_1 = batch_2.next();
                        _e.label = 2;
                    case 2:
                        if (!!batch_2_1.done) return [3, 10];
                        batchOperation = batch_2_1.value;
                        index += 1;
                        if (!(batchOperation.operation === 'createObject')) return [3, 4];
                        _a = appendInfo;
                        return [4, createObject.getInfoAfterExecution({
                                operation: ['createObject', batchOperation.collection, batchOperation.args],
                                preInfo: { changes: [context.preInfo.changes[index]] },
                                storageManager: context.storageManager,
                                result: context.result.info[batchOperation.placeholder],
                            })];
                    case 3:
                        _a.apply(void 0, [_e.sent()]);
                        return [3, 9];
                    case 4:
                        if (!(batchOperation.operation === 'updateObjects')) return [3, 6];
                        _b = appendInfo;
                        return [4, updateObject.getInfoAfterExecution({
                                operation: ['updateObjects', batchOperation.collection, batchOperation.where, batchOperation.updates],
                                preInfo: { changes: [context.preInfo.changes[index]] },
                                storageManager: context.storageManager,
                                result: context.result,
                            })];
                    case 5:
                        _b.apply(void 0, [_e.sent()]);
                        return [3, 9];
                    case 6:
                        if (!(batchOperation.operation === 'deleteObjects')) return [3, 8];
                        _c = appendInfo;
                        return [4, deleteObject.getInfoAfterExecution({
                                operation: ['deleteObjects', batchOperation.collection, batchOperation.where],
                                preInfo: { changes: [context.preInfo.changes[index]] },
                                storageManager: context.storageManager,
                                result: context.result,
                            })];
                    case 7:
                        _c.apply(void 0, [_e.sent()]);
                        return [3, 9];
                    case 8: throw new Error("Change watcher middleware encountered unknown batch operation: " + batchOperation.operation);
                    case 9:
                        batch_2_1 = batch_2.next();
                        return [3, 2];
                    case 10: return [3, 13];
                    case 11:
                        e_6_1 = _e.sent();
                        e_6 = { error: e_6_1 };
                        return [3, 13];
                    case 12:
                        try {
                            if (batch_2_1 && !batch_2_1.done && (_d = batch_2.return)) _d.call(batch_2);
                        }
                        finally { if (e_6) throw e_6.error; }
                        return [7];
                    case 13: return [2, {
                            changes: changes
                        }];
                }
            });
        });
    },
};
function _findObjectsInvolvedInFilteredOperation(operation, storageManager) {
    return __awaiter(this, void 0, void 0, function () {
        var collection;
        return __generator(this, function (_a) {
            collection = operation[1];
            return [2, storageManager.operation('findObjects', collection, operation[2])];
        });
    });
}
function _getChangeWhere(pk, collectionDefinition) {
    var e_7, _a;
    var where = {};
    var index = -1;
    try {
        for (var _b = __values(collectionDefinition.pkIndex), _c = _b.next(); !_c.done; _c = _b.next()) {
            var pkFieldName = _c.value;
            index += 1;
            if (typeof pkFieldName !== 'string') {
                throw new Error("Collection " + collectionDefinition.name + " has primary type unsupported by change watch middleware");
            }
            where[pkFieldName] = pk[index];
        }
    }
    catch (e_7_1) { e_7 = { error: e_7_1 }; }
    finally {
        try {
            if (_c && !_c.done && (_a = _b.return)) _a.call(_b);
        }
        finally { if (e_7) throw e_7.error; }
    }
    return where;
}
exports._getChangeWhere = _getChangeWhere;
exports.DEFAULT_OPERATION_WATCHERS = {
    createObject: createObject,
    updateObject: updateObject,
    updateObjects: updateObject,
    deleteObject: deleteObject,
    deleteObjects: deleteObject,
    executeBatch: executeBatch,
};
//# sourceMappingURL=operation-watchers.js.map