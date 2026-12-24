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
Object.defineProperty(exports, "__esModule", { value: true });
var relationships_1 = require("./relationships");
exports.COLLECTION_OPERATIONS = new Set([
    'createObject',
    'findObject',
    'findObjects',
    'countObjects',
    'updateObject',
    'updateObjects',
    'deleteObject',
    'deleteObjects',
]);
var CORE_OPERATIONS = exports.COLLECTION_OPERATIONS;
var PLUGGABLE_CORE_OPERATIONS = new Set([
    'alterSchema'
]);
var IDENTIFIER_REGEX = /(?:([a-zA-Z]+)(\:))?(?:([a-zA-Z]+)(\.))?([a-zA-Z]+)/;
function _parseIdentifier(identifier) {
    var parts = IDENTIFIER_REGEX.exec(identifier);
    return {
        project: parts[1] || null,
        backend: parts[3] || null,
        operation: parts[5],
    };
}
exports._parseIdentifier = _parseIdentifier;
var StorageBackend = (function () {
    function StorageBackend() {
        this.type = null;
        this.pluggableOperations = new Set();
        this.features = {};
        this.customFeatures = {};
        this.operations = {};
    }
    StorageBackend.prototype.configure = function (_a) {
        var registry = _a.registry;
        this.registry = registry;
        for (var _i = 0, _b = Object.keys(this.customFeatures); _i < _b.length; _i++) {
            var key = _b[_i];
            if (key.indexOf('.') === -1) {
                throw new Error("Custom storage backend features must be namespaced with a '.', e.g. 'dexie.getVersionHistory'");
            }
        }
    };
    StorageBackend.prototype.use = function (plugin) {
        plugin.install(this);
    };
    StorageBackend.prototype.cleanup = function () {
        return __awaiter(this, void 0, void 0, function () { return __generator(this, function (_a) {
            return [2];
        }); });
    };
    StorageBackend.prototype.migrate = function (_a) {
        var database = (_a === void 0 ? {} : _a).database;
        return __awaiter(this, void 0, void 0, function () { return __generator(this, function (_b) {
            return [2];
        }); });
    };
    StorageBackend.prototype.findObject = function (collection, query, options) {
        return __awaiter(this, void 0, void 0, function () {
            var objects;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0: return [4, this.findObjects(collection, query, __assign(__assign({}, options), { limit: 1 }))];
                    case 1:
                        objects = _a.sent();
                        if (!objects.length) {
                            return [2, null];
                        }
                        return [2, objects[0]];
                }
            });
        });
    };
    StorageBackend.prototype.countObjects = function (collection, query, options) {
        return __awaiter(this, void 0, void 0, function () {
            var objects;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0: return [4, this.findObjects(collection, query)];
                    case 1:
                        objects = _a.sent();
                        return [2, objects.length];
                }
            });
        });
    };
    StorageBackend.prototype.updateObject = function (collection, object, updates, options) {
        return __awaiter(this, void 0, void 0, function () {
            var definition, where, _i, _a, pkField;
            var _b;
            return __generator(this, function (_c) {
                switch (_c.label) {
                    case 0:
                        definition = this.registry.collections[collection];
                        if (!(typeof definition.pkIndex === 'string')) return [3, 2];
                        return [4, this.updateObjects(collection, (_b = {}, _b[definition.pkIndex] = object[definition.pkIndex], _b), updates, options)];
                    case 1: return [2, _c.sent()];
                    case 2:
                        if (!(definition.pkIndex instanceof Array)) return [3, 4];
                        where = {};
                        for (_i = 0, _a = definition.pkIndex; _i < _a.length; _i++) {
                            pkField = _a[_i];
                            if (relationships_1.isRelationshipReference(pkField)) {
                                throw new Error('Updating single objects with relation pks is not supported yet');
                            }
                            where[pkField] = object[pkField];
                        }
                        return [4, this.updateObjects(collection, where, updates, options)];
                    case 3: return [2, _c.sent()];
                    case 4: throw new Error('Updating single objects with relation pks is not supported yet');
                }
            });
        });
    };
    StorageBackend.prototype.deleteObject = function (collection, object, options) {
        return __awaiter(this, void 0, void 0, function () {
            var definition;
            var _a;
            return __generator(this, function (_b) {
                switch (_b.label) {
                    case 0:
                        definition = this.registry.collections[collection];
                        if (!(typeof definition.pkIndex === 'string')) return [3, 2];
                        return [4, this.deleteObjects(collection, (_a = {}, _a[definition.pkIndex] = object[definition.pkIndex], _a), __assign(__assign({}, (options || {})), { limit: 1 }))];
                    case 1:
                        _b.sent();
                        return [3, 3];
                    case 2: throw new Error('Updating single objects with compound pks is not supported yet');
                    case 3: return [2];
                }
            });
        });
    };
    StorageBackend.prototype.executeBatch = function (batch) {
        return __awaiter(this, void 0, void 0, function () {
            return __generator(this, function (_a) {
                throw new Error('Not implemented');
            });
        });
    };
    StorageBackend.prototype.supports = function (feature) {
        return CORE_OPERATIONS.has(feature) || !!this.features[feature] || !!this.customFeatures[feature] || !!this.operations[feature];
    };
    StorageBackend.prototype.operation = function (operation) {
        var args = [];
        for (var _i = 1; _i < arguments.length; _i++) {
            args[_i - 1] = arguments[_i];
        }
        return __awaiter(this, void 0, void 0, function () {
            var unsupported, parsedIdentifier, method, registeredOperation;
            return __generator(this, function (_a) {
                unsupported = function (reason) {
                    throw new Error("Unsupported storage backend operation: " + operation + " (" + reason + ")");
                };
                if (!this.supports(operation)) {
                    unsupported('no-support-detected');
                }
                parsedIdentifier = _parseIdentifier(operation);
                if (!parsedIdentifier.project && !parsedIdentifier.backend) {
                    method = this[parsedIdentifier.operation];
                    if (!method) {
                        unsupported('no-method-found');
                    }
                    return [2, method.apply(this, args)];
                }
                registeredOperation = this.operations[operation];
                if (!registeredOperation) {
                    unsupported('no-registration-found');
                }
                return [2, registeredOperation.apply(void 0, args)];
            });
        });
    };
    StorageBackend.prototype.registerOperation = function (identifier, operation) {
        _validateOperationRegistration(identifier, this);
        this.operations[identifier] = operation;
    };
    return StorageBackend;
}());
exports.StorageBackend = StorageBackend;
var StorageBackendPlugin = (function () {
    function StorageBackendPlugin() {
    }
    StorageBackendPlugin.prototype.install = function (backend) {
        this.backend = backend;
    };
    return StorageBackendPlugin;
}());
exports.StorageBackendPlugin = StorageBackendPlugin;
function _validateOperationRegistration(identifier, backend) {
    var parsedIdentifier = _parseIdentifier(identifier);
    if (!parsedIdentifier.project) {
        if (!parsedIdentifier.backend && !PLUGGABLE_CORE_OPERATIONS.has(identifier)) {
            throw new Error("Cannot register non-standard top-level operation '" + identifier + "'");
        }
        if (parsedIdentifier.backend && !backend.pluggableOperations.has(parsedIdentifier.operation)) {
            throw new Error("Cannot register non-standard backend-specific operation '" + identifier + "'");
        }
    }
    return true;
}
exports._validateOperationRegistration = _validateOperationRegistration;
//# sourceMappingURL=backend.js.map