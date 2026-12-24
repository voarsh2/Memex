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
var backend_1 = require("./backend");
var __1 = __importDefault(require(".."));
var DummyStorageBackend = (function (_super) {
    __extends(DummyStorageBackend, _super);
    function DummyStorageBackend() {
        var _this = _super !== null && _super.apply(this, arguments) || this;
        _this.type = 'dummy';
        _this.dummmy = 'test';
        return _this;
    }
    DummyStorageBackend.prototype.createObject = function () {
        return __awaiter(this, void 0, void 0, function () { return __generator(this, function (_a) {
            return [2];
        }); });
    };
    DummyStorageBackend.prototype.rawCreateObjects = function () {
        return __awaiter(this, void 0, void 0, function () { return __generator(this, function (_a) {
            return [2];
        }); });
    };
    DummyStorageBackend.prototype.findObjects = function () {
        return __awaiter(this, void 0, void 0, function () { return __generator(this, function (_a) {
            return [2, []];
        }); });
    };
    DummyStorageBackend.prototype.updateObjects = function () {
        return __awaiter(this, void 0, void 0, function () { return __generator(this, function (_a) {
            return [2];
        }); });
    };
    DummyStorageBackend.prototype.deleteObjects = function () {
        return __awaiter(this, void 0, void 0, function () { return __generator(this, function (_a) {
            return [2];
        }); });
    };
    return DummyStorageBackend;
}(backend_1.StorageBackend));
describe('Backend base class', function () {
    describe('Core operations', function () {
        it('should be able to update objects correctly', function () { return __awaiter(void 0, void 0, void 0, function () {
            var backend, updates, storageManager;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0:
                        backend = new DummyStorageBackend();
                        updates = [];
                        backend.updateObjects = function () {
                            var args = [];
                            for (var _i = 0; _i < arguments.length; _i++) {
                                args[_i] = arguments[_i];
                            }
                            return __awaiter(void 0, void 0, void 0, function () { return __generator(this, function (_a) {
                                updates.push(args);
                                return [2];
                            }); });
                        };
                        storageManager = new __1.default({ backend: backend });
                        storageManager.registry.registerCollections({
                            user: {
                                version: new Date(2018, 7, 31),
                                fields: {
                                    identifier: { type: 'string' },
                                    passwordHash: { type: 'string', optional: true },
                                    isActive: { type: 'boolean' },
                                },
                                indices: [
                                    { field: 'identifier' },
                                ]
                            },
                        });
                        return [4, storageManager.finishInitialization()];
                    case 1:
                        _a.sent();
                        return [4, backend.updateObject('user', { id: 1, identifier: 'foo' }, { identifier: 'bla' }, 'options')];
                    case 2:
                        _a.sent();
                        expect_1.default(updates).toEqual([
                            ['user', { id: 1 }, { identifier: 'bla' }, 'options']
                        ]);
                        return [2];
                }
            });
        }); });
    });
    describe('Core operations', function () {
        it('should be able to update objects with compound primary keys correctly', function () { return __awaiter(void 0, void 0, void 0, function () {
            var backend, updates, storageManager;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0:
                        backend = new DummyStorageBackend();
                        updates = [];
                        backend.updateObjects = function () {
                            var args = [];
                            for (var _i = 0; _i < arguments.length; _i++) {
                                args[_i] = arguments[_i];
                            }
                            return __awaiter(void 0, void 0, void 0, function () { return __generator(this, function (_a) {
                                updates.push(args);
                                return [2];
                            }); });
                        };
                        storageManager = new __1.default({ backend: backend });
                        storageManager.registry.registerCollections({
                            user: {
                                version: new Date(2018, 7, 31),
                                fields: {
                                    identifier: { type: 'string' },
                                    passwordHash: { type: 'string', optional: true },
                                    isActive: { type: 'boolean' },
                                },
                                indices: [
                                    { field: ['identifier', 'isActive'], pk: true },
                                ]
                            },
                        });
                        return [4, storageManager.finishInitialization()];
                    case 1:
                        _a.sent();
                        return [4, backend.updateObject('user', { identifier: 'foo', isActive: true, passwordHash: 'muahaha' }, { identifier: 'bla' }, 'options')];
                    case 2:
                        _a.sent();
                        expect_1.default(updates).toEqual([
                            ['user', { identifier: 'foo', isActive: true }, { identifier: 'bla' }, 'options']
                        ]);
                        return [2];
                }
            });
        }); });
    });
    describe('Plugins', function () {
        it('should register plugins correctly', function () { return __awaiter(void 0, void 0, void 0, function () {
            var operationCalls, DummyStorageBackendPlugin, backend, _a;
            return __generator(this, function (_b) {
                switch (_b.label) {
                    case 0:
                        operationCalls = [];
                        DummyStorageBackendPlugin = (function (_super) {
                            __extends(DummyStorageBackendPlugin, _super);
                            function DummyStorageBackendPlugin() {
                                return _super !== null && _super.apply(this, arguments) || this;
                            }
                            DummyStorageBackendPlugin.prototype.install = function (backend) {
                                var _this = this;
                                _super.prototype.install.call(this, backend);
                                backend.registerOperation('myproject:dummy.doSomething', function () {
                                    var args = [];
                                    for (var _i = 0; _i < arguments.length; _i++) {
                                        args[_i] = arguments[_i];
                                    }
                                    return __awaiter(_this, void 0, void 0, function () {
                                        return __generator(this, function (_a) {
                                            operationCalls.push({ args: args });
                                            return [2, this.backend.dummmy];
                                        });
                                    });
                                });
                            };
                            return DummyStorageBackendPlugin;
                        }(backend_1.StorageBackendPlugin));
                        backend = new DummyStorageBackend();
                        backend.use(new DummyStorageBackendPlugin());
                        _a = expect_1.default;
                        return [4, backend.operation('myproject:dummy.doSomething', 'foo', 'bar')];
                    case 1:
                        _a.apply(void 0, [_b.sent()]).toEqual('test');
                        expect_1.default(operationCalls).toEqual([{ args: ['foo', 'bar'] }]);
                        return [2];
                }
            });
        }); });
        it('should allow registering standard top-level operations', function () { return __awaiter(void 0, void 0, void 0, function () {
            return __generator(this, function (_a) {
                expect_1.default(backend_1._validateOperationRegistration('alterSchema', { type: 'dummy', pluggableOperations: new Set() })).toEqual(true);
                return [2];
            });
        }); });
        it('should prevent registering unknown top-level operations', function () { return __awaiter(void 0, void 0, void 0, function () {
            return __generator(this, function (_a) {
                expect_1.default(function () { return backend_1._validateOperationRegistration('bla', { type: 'dummy', pluggableOperations: new Set() }); }).toThrow("Cannot register non-standard top-level operation 'bla'");
                return [2];
            });
        }); });
        it('should allow registering well-known backend-specific operations', function () { return __awaiter(void 0, void 0, void 0, function () {
            return __generator(this, function (_a) {
                expect_1.default(backend_1._validateOperationRegistration('dummy.bla', { type: 'dummy', pluggableOperations: new Set(['bla']) })).toEqual(true);
                return [2];
            });
        }); });
        it('should prevent registering unknown backend-specific operations', function () { return __awaiter(void 0, void 0, void 0, function () {
            return __generator(this, function (_a) {
                expect_1.default(function () { return backend_1._validateOperationRegistration('dummy.bla', { type: 'dummy', pluggableOperations: new Set(['foo']) }); }).toThrow("Cannot register non-standard backend-specific operation 'dummy.bla'");
                return [2];
            });
        }); });
    });
});
describe('Operation identifier parsing', function () {
    it('should parse a simple name', function () {
        expect_1.default(backend_1._parseIdentifier('operation')).toEqual({
            project: null,
            backend: null,
            operation: 'operation'
        });
    });
    it('should parse a name with a backend', function () {
        expect_1.default(backend_1._parseIdentifier('backend.operation')).toEqual({
            project: null,
            backend: 'backend',
            operation: 'operation'
        });
    });
    it('should parse a name with a project and a backend', function () {
        expect_1.default(backend_1._parseIdentifier('project:backend.operation')).toEqual({
            project: 'project',
            backend: 'backend',
            operation: 'operation'
        });
    });
    it('should parse a name with a project', function () {
        expect_1.default(backend_1._parseIdentifier('project:operation')).toEqual({
            project: 'project',
            backend: null,
            operation: 'operation'
        });
    });
});
//# sourceMappingURL=backend.test.js.map