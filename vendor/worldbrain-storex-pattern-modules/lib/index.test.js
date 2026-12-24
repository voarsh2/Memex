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
var _1 = require(".");
var storex_1 = __importDefault(require("@worldbrain/storex"));
var TestUserStorageModule = (function (_super) {
    __extends(TestUserStorageModule, _super);
    function TestUserStorageModule() {
        return _super !== null && _super.apply(this, arguments) || this;
    }
    TestUserStorageModule.prototype.getConfig = function () {
        return {
            collections: {
                user: {
                    version: new Date(2019, 1, 1),
                    fields: {
                        displayName: { type: 'text' },
                    }
                }
            },
            operations: {
                createUser: {
                    operation: 'createObject',
                    collection: 'user',
                },
                updateDisplayNameById: {
                    operation: 'updateObject',
                    collection: 'user',
                    args: [
                        { id: '$id:auto-pk' },
                        { displayName: '$displayName:string' }
                    ]
                }
            }
        };
    };
    TestUserStorageModule.prototype.registerUser = function (_a) {
        var displayName = _a.displayName;
        return __awaiter(this, void 0, void 0, function () {
            return __generator(this, function (_b) {
                switch (_b.label) {
                    case 0: return [4, this.operation('createUser', { displayName: displayName })];
                    case 1:
                        _b.sent();
                        return [2];
                }
            });
        });
    };
    TestUserStorageModule.prototype.updateDisplayNameById = function (id, displayName) {
        return __awaiter(this, void 0, void 0, function () {
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0: return [4, this.operation('updateDisplayNameById', { id: id, displayName: displayName })];
                    case 1: return [2, _a.sent()];
                }
            });
        });
    };
    return TestUserStorageModule;
}(_1.StorageModule));
describe('StorageModule', function () {
    it('should be able to execute operations', function () { return __awaiter(void 0, void 0, void 0, function () {
        var executions, users, _a;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    executions = [];
                    users = new TestUserStorageModule({ storageManager: null, operationExecuter: function (_a) {
                            var name = _a.name, context = _a.context, method = _a.method, render = _a.render;
                            return __awaiter(void 0, void 0, void 0, function () {
                                return __generator(this, function (_b) {
                                    executions.push({ name: name, context: context, method: method, rendered: render() });
                                    return [2, 'bla'];
                                });
                            });
                        } });
                    _a = expect_1.default;
                    return [4, users.updateDisplayNameById(1, 'John Doe')];
                case 1:
                    _a.apply(void 0, [_b.sent()]).toEqual('bla');
                    expect_1.default(executions).toEqual([
                        { name: 'updateDisplayNameById', context: { id: 1, displayName: 'John Doe' }, rendered: [
                                'updateObject', 'user', { id: 1 }, { displayName: 'John Doe' }
                            ] }
                    ]);
                    return [2];
            }
        });
    }); });
    it('should be able to automatically generate createObject operations', function () { return __awaiter(void 0, void 0, void 0, function () {
        var executions, users;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    executions = [];
                    users = new TestUserStorageModule({ storageManager: null, operationExecuter: function (_a) {
                            var name = _a.name, context = _a.context, method = _a.method, render = _a.render;
                            return __awaiter(void 0, void 0, void 0, function () {
                                return __generator(this, function (_b) {
                                    executions.push({ name: name, context: context, method: method, rendered: render() });
                                    return [2];
                                });
                            });
                        } });
                    return [4, users.registerUser({ displayName: 'John Doe' })];
                case 1:
                    _a.sent();
                    expect_1.default(executions).toEqual([
                        { name: 'createUser', context: { displayName: 'John Doe' }, rendered: [
                                'createObject', 'user', { displayName: 'John Doe' }
                            ] }
                    ]);
                    return [2];
            }
        });
    }); });
});
describe('Storage module helper functions', function () {
    it('should be able to register all collections in a module map', function () { return __awaiter(void 0, void 0, void 0, function () {
        var storageManager, modules;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    storageManager = new storex_1.default({ backend: {
                            configure: function () { return null; },
                        } });
                    modules = { users: new TestUserStorageModule({ storageManager: storageManager }) };
                    _1.registerModuleMapCollections(storageManager.registry, modules);
                    return [4, storageManager.finishInitialization()];
                case 1:
                    _a.sent();
                    expect_1.default(storageManager.registry.getCollectionsByVersion(new Date(2019, 1, 1))).toEqual(expect_1.default.objectContaining({
                        user: expect_1.default.objectContaining({
                            fields: expect_1.default.objectContaining({
                                displayName: expect_1.default.objectContaining({ type: 'text' }),
                            })
                        })
                    }));
                    return [2];
            }
        });
    }); });
    it('should be able to register all collections in a module', function () { return __awaiter(void 0, void 0, void 0, function () {
        var storageManager, usersModule;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    storageManager = new storex_1.default({ backend: {
                            configure: function () { return null; },
                        } });
                    usersModule = new TestUserStorageModule({ storageManager: storageManager });
                    _1.registerModuleCollections(storageManager.registry, usersModule);
                    return [4, storageManager.finishInitialization()];
                case 1:
                    _a.sent();
                    expect_1.default(storageManager.registry.getCollectionsByVersion(new Date(2019, 1, 1))).toEqual(expect_1.default.objectContaining({
                        user: expect_1.default.objectContaining({
                            fields: expect_1.default.objectContaining({
                                displayName: expect_1.default.objectContaining({ type: 'text' }),
                            })
                        })
                    }));
                    return [2];
            }
        });
    }); });
});
//# sourceMappingURL=index.test.js.map