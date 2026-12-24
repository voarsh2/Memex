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
var __spreadArrays = (this && this.__spreadArrays) || function () {
    for (var s = 0, i = 0, il = arguments.length; i < il; i++) s += arguments[i].length;
    for (var r = Array(s), k = 0, i = 0; i < il; i++)
        for (var a = arguments[i], j = 0, jl = a.length; j < jl; j++, k++)
            r[k] = a[j];
    return r;
};
function __export(m) {
    for (var p in m) if (!exports.hasOwnProperty(p)) exports[p] = m[p];
}
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
var fromPairs = require('lodash/fromPairs');
var registry_1 = __importDefault(require("./registry"));
var fields_1 = require("./fields");
var backend_1 = require("./types/backend");
var registry_2 = require("./registry");
exports.StorageRegistry = registry_2.default;
var COLLECTION_OPERATION_ALIASES = {
    findOneObject: 'findObject',
    findAllObjects: 'findObjects',
    updateOneObject: 'updateObject',
    updateAllObject: 'updateObjects',
    deleteOneObject: 'deleteObject',
    deleteAllObjects: 'deleteObjects',
};
var StorageManager = (function () {
    function StorageManager(_a) {
        var backend = _a.backend, fieldTypes = _a.fieldTypes;
        this._middleware = [];
        this.registry = new registry_1.default({ fieldTypes: fieldTypes || fields_1.createDefaultFieldTypeRegistry() });
        this.backend = backend;
        this.backend.configure({ registry: this.registry });
    }
    StorageManager.prototype.setMiddleware = function (middleware) {
        this._middleware = middleware;
        this._middleware.reverse();
    };
    StorageManager.prototype.finishInitialization = function () {
        return __awaiter(this, void 0, void 0, function () {
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0: return [4, this.registry.finishInitialization()];
                    case 1:
                        _a.sent();
                        return [2];
                }
            });
        });
    };
    StorageManager.prototype.collection = function (collectionName) {
        var _this = this;
        var operation = function (operationName) { return function () {
            var args = [];
            for (var _i = 0; _i < arguments.length; _i++) {
                args[_i] = arguments[_i];
            }
            return _this.operation.apply(_this, __spreadArrays([operationName, collectionName], args));
        }; };
        return fromPairs(__spreadArrays(Array.from(backend_1.COLLECTION_OPERATIONS).map(function (operationName) { return [operationName, operation(operationName)]; }), Object.entries(COLLECTION_OPERATION_ALIASES).map(function (_a) {
            var alias = _a[0], target = _a[1];
            return [alias, operation(target)];
        })));
    };
    StorageManager.prototype.operation = function (operationName) {
        var args = [];
        for (var _i = 1; _i < arguments.length; _i++) {
            args[_i - 1] = arguments[_i];
        }
        return __awaiter(this, void 0, void 0, function () {
            var next, extraData, _a, _b, middleware;
            var _this = this;
            return __generator(this, function (_c) {
                next = {
                    process: function (_a) {
                        var _b;
                        var operation = _a.operation;
                        return (_b = _this.backend).operation.apply(_b, __spreadArrays([operation[0]], operation.slice(1)));
                    }
                };
                extraData = {};
                for (_a = 0, _b = this._middleware; _a < _b.length; _a++) {
                    middleware = _b[_a];
                    next = (function (currentNext, currentMiddleware) { return ({
                        process: function (args) { return __awaiter(_this, void 0, void 0, function () {
                            var result;
                            return __generator(this, function (_a) {
                                switch (_a.label) {
                                    case 0:
                                        extraData = __assign(__assign({}, extraData), (args.extraData || {}));
                                        return [4, currentMiddleware.process(__assign(__assign({}, args), { extraData: extraData, next: currentNext }))];
                                    case 1:
                                        result = _a.sent();
                                        return [2, result];
                                }
                            });
                        }); }
                    }); })(next, middleware);
                }
                return [2, next.process({ operation: __spreadArrays([operationName], args), extraData: extraData })];
            });
        });
    };
    return StorageManager;
}());
exports.default = StorageManager;
__export(require("./types"));
//# sourceMappingURL=index.js.map