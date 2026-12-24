"use strict";
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : new P(function (resolve) { resolve(result.value); }).then(fulfilled, rejected); }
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
var _this = this;
Object.defineProperty(exports, "__esModule", { value: true });
var chai_1 = require("chai");
var index_tests_1 = require("../index.tests");
var index_tests_2 = require("./index.tests");
describe('StorageBackend utils', function () {
    it('should handle createObject()s with childOf relationships correctly', function () { return __awaiter(_this, void 0, void 0, function () {
        var ids, backend, storageManager, email, passwordHash, expires, user;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    ids = {};
                    backend = new index_tests_2.FakeStorageBackend({
                        idGenerator: function (collection) {
                            ids[collection] = ids[collection] || 0;
                            return collection + "-" + (++ids[collection]).toString();
                        }
                    });
                    return [4, index_tests_1.createTestStorageManager(backend)];
                case 1:
                    storageManager = _a.sent();
                    email = 'blub@bla.com', passwordHash = 'hashed!', expires = Date.now() + 1000 * 60 * 60 * 24;
                    return [4, storageManager.collection('user').createObject(index_tests_1.generateTestObject({ email: email, passwordHash: passwordHash, expires: expires }))];
                case 2:
                    user = (_a.sent()).object;
                    chai_1.expect(user).to.deep.equal({
                        id: 'user-1',
                        identifier: "email:" + email,
                        passwordHash: passwordHash,
                        isActive: false,
                        emails: [
                            {
                                id: 'userEmail-1',
                                user: 'user-1',
                                email: email,
                                isVerified: false,
                                isPrimary: true,
                                verificationCode: {
                                    id: 'userEmailVerificationCode-1',
                                    userEmail: 'userEmail-1',
                                    expires: expires,
                                    code: 'bla'
                                }
                            }
                        ]
                    });
                    chai_1.expect(backend.createOperations).to.deep.equal([
                        {
                            id: 'user-1',
                            object: {
                                identifier: 'email:blub@bla.com',
                                passwordHash: 'hashed!',
                                isActive: false
                            },
                        },
                        {
                            id: 'userEmail-1',
                            object: {
                                user: 'user-1',
                                email: 'blub@bla.com',
                                isVerified: false,
                                isPrimary: true,
                            },
                        },
                        {
                            id: 'userEmailVerificationCode-1',
                            object: {
                                userEmail: 'userEmail-1',
                                expires: expires,
                                code: 'bla'
                            },
                        }
                    ]);
                    return [2];
            }
        });
    }); });
});
//# sourceMappingURL=utils.test.js.map