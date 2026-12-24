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
function __export(m) {
    for (var p in m) if (!exports.hasOwnProperty(p)) exports[p] = m[p];
}
Object.defineProperty(exports, "__esModule", { value: true });
var storex_1 = require("@worldbrain/storex");
var operations_1 = require("./operations");
__export(require("./types"));
var StorageModule = (function () {
    function StorageModule(_a) {
        var storageManager = _a.storageManager, operationExecuter = _a.operationExecuter;
        this.debug = false;
        this._operationExecuter = operationExecuter || _defaultOperationExecutor(storageManager);
    }
    StorageModule.prototype._initConfig = function () {
        if (!this._config) {
            this._config = this.getConfig();
            _autoGenerateOperations(this);
        }
    };
    Object.defineProperty(StorageModule.prototype, "collections", {
        get: function () {
            this._initConfig();
            return this._config.collections;
        },
        enumerable: true,
        configurable: true
    });
    Object.defineProperty(StorageModule.prototype, "operations", {
        get: function () {
            this._initConfig();
            return this._config.operations;
        },
        enumerable: true,
        configurable: true
    });
    StorageModule.prototype.operation = function (name, context, _method) {
        return __awaiter(this, void 0, void 0, function () {
            var _this = this;
            return __generator(this, function (_a) {
                if (this._operationExecuter) {
                    return [2, this._operationExecuter({
                            name: name, context: context, debug: this.debug, method: _method, render: function () {
                                var removeUndefinedValues = name === 'createObject';
                                return _renderOperation(_this.operations[name], context, { removeUndefinedValues: removeUndefinedValues });
                            }
                        })];
                }
                return [2];
            });
        });
    };
    return StorageModule;
}());
exports.StorageModule = StorageModule;
function registerModuleMapCollections(collectionRegistry, modules, options) {
    var e_1, _a;
    if (options === void 0) { options = {}; }
    try {
        for (var _b = __values(Object.values(modules)), _c = _b.next(); !_c.done; _c = _b.next()) {
            var storageModule = _c.value;
            registerModuleCollections(collectionRegistry, storageModule, options);
        }
    }
    catch (e_1_1) { e_1 = { error: e_1_1 }; }
    finally {
        try {
            if (_c && !_c.done && (_a = _b.return)) _a.call(_b);
        }
        finally { if (e_1) throw e_1.error; }
    }
}
exports.registerModuleMapCollections = registerModuleMapCollections;
function registerModuleCollections(collectionRegistry, storageModule, options) {
    var e_2, _a;
    if (options === void 0) { options = {}; }
    options.version = options.version || new Date();
    try {
        for (var _b = __values(Object.entries(storageModule.getConfig().collections || {})), _c = _b.next(); !_c.done; _c = _b.next()) {
            var _d = __read(_c.value, 2), collectionName = _d[0], collectionDefinition = _d[1];
            var history_1 = collectionDefinition.history || [];
            history_1.push(collectionDefinition);
            collectionRegistry.registerCollection(collectionName, history_1.filter(function (definition) { return definition.version.getTime() <= options.version.getTime(); }).map(function (definition) { return (__assign({}, definition)); }));
        }
    }
    catch (e_2_1) { e_2 = { error: e_2_1 }; }
    finally {
        try {
            if (_c && !_c.done && (_a = _b.return)) _a.call(_b);
        }
        finally { if (e_2) throw e_2.error; }
    }
}
exports.registerModuleCollections = registerModuleCollections;
function _defaultOperationExecutor(storageManager) {
    var _this = this;
    return function (_a) {
        var name = _a.name, render = _a.render, debug = _a.debug;
        return __awaiter(_this, void 0, void 0, function () {
            var _b, operation, args, result;
            return __generator(this, function (_c) {
                switch (_c.label) {
                    case 0:
                        _b = __read(render()), operation = _b[0], args = _b.slice(1);
                        if (debug) {
                            _debugOperation('pre-op', name, operation, args, null, debug);
                        }
                        return [4, storageManager.operation.apply(storageManager, __spread([operation], args))];
                    case 1:
                        result = _c.sent();
                        if (debug && debug.includeReturnValues) {
                            _debugOperation('post-op', name, operation, args, result, debug);
                        }
                        return [2, result];
                }
            });
        });
    };
}
exports._defaultOperationExecutor = _defaultOperationExecutor;
function _debugOperation(stage, moduleOperation, backendOperation, args, result, config) {
    var print = function (msg, operation, object) {
        if (config.printDeepObjects) {
            object = require('util').inspect(object, false, null, true);
        }
        console.debug(msg, operation, object);
    };
    var show = function () {
        if (stage === 'pre-op') {
            print('DEBUG - executing storage operation "%s" with args', backendOperation, args);
        }
        else {
            print('DEBUG - storage backend operation "%s" returned', backendOperation, result);
        }
    };
    if (typeof config === 'boolean') {
        show();
        return;
    }
    var maybeDebugConfig = config;
    var onlyOperations = maybeDebugConfig.onlyModuleOperations;
    if (!onlyOperations || onlyOperations.indexOf(moduleOperation) >= 0) {
        show();
    }
}
exports._debugOperation = _debugOperation;
function _renderOperation(operation, context, options) {
    var args = [operation.operation];
    if (operation.collection) {
        args.push(operation.collection);
    }
    var rendered = operations_1.renderOperationArgs(operation.args, context, options);
    if (operation.args instanceof Array) {
        args.push.apply(args, __spread(rendered));
    }
    else {
        args.push(rendered);
    }
    return args;
}
exports._renderOperation = _renderOperation;
function _autoGenerateOperations(storageModule) {
    var e_3, _a, e_4, _b, e_5, _c;
    try {
        for (var _d = __values(Object.values(storageModule.operations)), _e = _d.next(); !_e.done; _e = _d.next()) {
            var operationDefinition = _e.value;
            if (operationDefinition.operation === 'createObject') {
                if (operationDefinition['args']) {
                    continue;
                }
                var collectionDefinition = storageModule.collections[operationDefinition.collection];
                if (collectionDefinition instanceof Array) {
                    collectionDefinition = collectionDefinition.slice(-1)[0];
                }
                var args = operationDefinition['args'] = {};
                try {
                    for (var _f = (e_4 = void 0, __values(Object.entries(collectionDefinition.fields))), _g = _f.next(); !_g.done; _g = _f.next()) {
                        var _h = __read(_g.value, 2), fieldName = _h[0], fieldDefinition = _h[1];
                        args[fieldName] = "$" + fieldName + ":" + fieldDefinition.type;
                    }
                }
                catch (e_4_1) { e_4 = { error: e_4_1 }; }
                finally {
                    try {
                        if (_g && !_g.done && (_b = _f.return)) _b.call(_f);
                    }
                    finally { if (e_4) throw e_4.error; }
                }
                try {
                    for (var _j = (e_5 = void 0, __values(collectionDefinition.relationships || [])), _k = _j.next(); !_k.done; _k = _j.next()) {
                        var relationship = _k.value;
                        if (storex_1.isChildOfRelationship(relationship)) {
                            var alias = relationship.alias || storex_1.getChildOfRelationshipTarget(relationship);
                            args[alias] = "$" + alias;
                        }
                    }
                }
                catch (e_5_1) { e_5 = { error: e_5_1 }; }
                finally {
                    try {
                        if (_k && !_k.done && (_c = _j.return)) _c.call(_j);
                    }
                    finally { if (e_5) throw e_5.error; }
                }
            }
        }
    }
    catch (e_3_1) { e_3 = { error: e_3_1 }; }
    finally {
        try {
            if (_e && !_e.done && (_a = _d.return)) _a.call(_d);
        }
        finally { if (e_3) throw e_3.error; }
    }
}
exports._autoGenerateOperations = _autoGenerateOperations;
function withHistory(moduleConfig) {
    var e_6, _a;
    try {
        for (var _b = __values(Object.entries(moduleConfig.history.collections)), _c = _b.next(); !_c.done; _c = _b.next()) {
            var _d = __read(_c.value, 2), collectionName = _d[0], collectionHistory = _d[1];
            if (!moduleConfig.collections) {
                continue;
            }
            moduleConfig.collections[collectionName].history = collectionHistory;
        }
    }
    catch (e_6_1) { e_6 = { error: e_6_1 }; }
    finally {
        try {
            if (_c && !_c.done && (_a = _b.return)) _a.call(_b);
        }
        finally { if (e_6) throw e_6.error; }
    }
    return moduleConfig;
}
exports.withHistory = withHistory;
//# sourceMappingURL=index.js.map