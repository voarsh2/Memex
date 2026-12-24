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
var cloneDeep_1 = __importDefault(require("lodash/cloneDeep"));
var operation_watchers_1 = require("./operation-watchers");
var ChangeWatchMiddleware = (function () {
    function ChangeWatchMiddleware(options) {
        var _a, _b;
        this.options = options;
        this.enabled = true;
        this.getCollectionDefinition = (_a = options.getCollectionDefinition, (_a !== null && _a !== void 0 ? _a : (function (collection) { return options.storageManager.registry.collections[collection]; })));
        this.operationWatchers = (_b = options.operationWatchers, (_b !== null && _b !== void 0 ? _b : operation_watchers_1.DEFAULT_OPERATION_WATCHERS));
    }
    ChangeWatchMiddleware.prototype.process = function (context) {
        return __awaiter(this, void 0, void 0, function () {
            var originalOperation, modifiedOperation, executeNext, watcher, rawPreInfo, preInfo, result, postInfo;
            var _this = this;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0:
                        originalOperation = cloneDeep_1.default(context.operation);
                        executeNext = function (preInfo) {
                            if (!preInfo) {
                                preInfo = { changes: [] };
                            }
                            return context.next.process({
                                operation: modifiedOperation || cloneDeep_1.default(originalOperation),
                                extraData: {
                                    changeInfo: preInfo,
                                }
                            });
                        };
                        if (!this.enabled) {
                            return [2, executeNext()];
                        }
                        watcher = this.operationWatchers[context.operation[0]];
                        if (!watcher) {
                            return [2, executeNext()];
                        }
                        return [4, watcher.getInfoBeforeExecution({
                                operation: originalOperation,
                                storageManager: this.options.storageManager
                            })];
                    case 1:
                        rawPreInfo = _a.sent();
                        preInfo = {
                            changes: rawPreInfo.changes.filter(function (change) { return _this.options.shouldWatchCollection(change.collection); })
                        };
                        if (!preInfo.changes.length) {
                            return [2, executeNext()];
                        }
                        if (!watcher.transformOperation) return [3, 3];
                        return [4, watcher.transformOperation({
                                originalOperation: originalOperation,
                                storageManager: this.options.storageManager,
                                info: preInfo,
                            })];
                    case 2:
                        modifiedOperation = (_a.sent()) || undefined;
                        _a.label = 3;
                    case 3:
                        if (!this.options.preprocessOperation) return [3, 5];
                        return [4, this.options.preprocessOperation({ originalOperation: originalOperation, modifiedOperation: modifiedOperation, info: preInfo })];
                    case 4:
                        _a.sent();
                        _a.label = 5;
                    case 5: return [4, executeNext(preInfo)];
                    case 6:
                        result = _a.sent();
                        return [4, watcher.getInfoAfterExecution({
                                operation: originalOperation,
                                preInfo: rawPreInfo,
                                result: result,
                                storageManager: this.options.storageManager,
                            })];
                    case 7:
                        postInfo = _a.sent();
                        if (!this.options.postprocessOperation) return [3, 9];
                        return [4, this.options.postprocessOperation({ originalOperation: originalOperation, modifiedOperation: modifiedOperation, info: postInfo })];
                    case 8:
                        _a.sent();
                        _a.label = 9;
                    case 9: return [2, result];
                }
            });
        });
    };
    return ChangeWatchMiddleware;
}());
exports.ChangeWatchMiddleware = ChangeWatchMiddleware;
//# sourceMappingURL=index.js.map