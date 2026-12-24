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
Object.defineProperty(exports, "__esModule", { value: true });
var expect = require('expect');
var registry_1 = require("@worldbrain/storex/lib/registry");
var schema_1 = require("./schema");
var fields_1 = require("@worldbrain/storex/lib/fields");
describe('Dexie schema generation', function () {
    it('it should work', function () { return __awaiter(void 0, void 0, void 0, function () {
        var storageRegisty, migrateEggs, dexieSchemas;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    storageRegisty = new registry_1.default({
                        fieldTypes: new fields_1.FieldTypeRegistry(),
                    });
                    storageRegisty.registerCollection('spam', {
                        version: new Date(2018, 5, 20),
                        fields: {
                            slug: { type: 'string' },
                            field1: { type: 'string' },
                        },
                        indices: [{ field: 'slug', pk: true }],
                    });
                    migrateEggs = function () { return Promise.resolve(); };
                    storageRegisty.registerCollection('eggs', [
                        {
                            version: new Date(2018, 5, 20),
                            fields: {
                                slug: { type: 'string' },
                                field1: { type: 'string' },
                            },
                            indices: [{ field: 'slug', pk: true }],
                        },
                        {
                            version: new Date(2018, 5, 25),
                            fields: {
                                slug: { type: 'string' },
                                field1: { type: 'string' },
                                field2: { type: 'text' },
                            },
                            indices: [{ field: 'slug', pk: true }, { field: 'field2' }],
                            migrate: migrateEggs,
                        },
                    ]);
                    storageRegisty.registerCollection('foo', {
                        version: new Date(2018, 5, 28),
                        fields: {
                            slug: { type: 'string' },
                            field1: { type: 'string' },
                        },
                        indices: [{ field: 'slug', pk: true }],
                    });
                    storageRegisty.registerCollection('ham', {
                        version: new Date(2018, 6, 20),
                        fields: {
                            nameFirst: { type: 'string' },
                            nameLast: { type: 'string' },
                        },
                        indices: [
                            { field: ['nameLast', 'nameFirst'], pk: true },
                            { field: 'nameLast' },
                        ],
                    });
                    storageRegisty.registerCollection('people', {
                        version: new Date(2018, 6, 23),
                        fields: {
                            id: { type: 'string' },
                            name: { type: 'string' },
                            ssn: { type: 'string' },
                        },
                        indices: [
                            { field: 'id', pk: true, autoInc: true },
                            { field: 'ssn', unique: true },
                        ],
                    });
                    storageRegisty.registerCollection('dogs', {
                        version: new Date(2018, 6, 26),
                        fields: {
                            id: { type: 'string' },
                            biography: { type: 'text' },
                        },
                        indices: [
                            { field: 'biography', fullTextIndexName: 'biographyTerms' },
                            { field: 'id', pk: true },
                        ],
                    });
                    return [4, storageRegisty.finishInitialization()];
                case 1:
                    _a.sent();
                    dexieSchemas = schema_1.getDexieHistory(storageRegisty);
                    expect(dexieSchemas).toEqual([
                        {
                            dexieSchemaVersion: 1,
                            storexSchemaVersion: new Date(2018, 5, 20),
                            schema: {
                                eggs: 'slug',
                                spam: 'slug',
                            },
                        },
                        {
                            dexieSchemaVersion: 2,
                            storexSchemaVersion: new Date(2018, 5, 25),
                            schema: {
                                eggs: 'slug, *_field2_terms',
                                spam: 'slug',
                            },
                        },
                        {
                            dexieSchemaVersion: 3,
                            storexSchemaVersion: new Date(2018, 5, 28),
                            schema: {
                                eggs: 'slug, *_field2_terms',
                                foo: 'slug',
                                spam: 'slug',
                            },
                        },
                        {
                            dexieSchemaVersion: 4,
                            storexSchemaVersion: new Date(2018, 6, 20),
                            schema: {
                                eggs: 'slug, *_field2_terms',
                                foo: 'slug',
                                spam: 'slug',
                                ham: '[nameLast+nameFirst], nameLast',
                            },
                        },
                        {
                            dexieSchemaVersion: 5,
                            storexSchemaVersion: new Date(2018, 6, 23),
                            schema: {
                                eggs: 'slug, *_field2_terms',
                                foo: 'slug',
                                spam: 'slug',
                                ham: '[nameLast+nameFirst], nameLast',
                                people: '++id, &ssn',
                            },
                        },
                        {
                            dexieSchemaVersion: 6,
                            storexSchemaVersion: new Date(2018, 6, 26),
                            schema: {
                                eggs: 'slug, *_field2_terms',
                                foo: 'slug',
                                spam: 'slug',
                                ham: '[nameLast+nameFirst], nameLast',
                                people: '++id, &ssn',
                                dogs: 'id, *biographyTerms',
                            },
                        }
                    ]);
                    return [2];
            }
        });
    }); });
    it('should correctly index (single)ChildOf relationship fields', function () { return __awaiter(void 0, void 0, void 0, function () {
        var storageRegisty, dexieSchemas;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    storageRegisty = new registry_1.default({});
                    storageRegisty.registerCollections({
                        user: {
                            version: new Date(1),
                            fields: {
                                displayName: { type: 'string' }
                            }
                        },
                        profile: {
                            version: new Date(1),
                            fields: {
                                food: { type: 'string' }
                            },
                            relationships: [
                                { alias: 'theUser', singleChildOf: 'user', fieldName: 'user_id' }
                            ],
                            indices: [
                                { field: { relationship: 'theUser' } }
                            ]
                        },
                        email: {
                            version: new Date(1),
                            fields: {
                                address: { type: 'string' }
                            },
                            relationships: [
                                { alias: 'theUser', childOf: 'user', fieldName: 'user_id' }
                            ],
                            indices: [
                                { field: { relationship: 'theUser' } }
                            ]
                        }
                    });
                    return [4, storageRegisty.finishInitialization()];
                case 1:
                    _a.sent();
                    return [4, storageRegisty.finishInitialization()];
                case 2:
                    _a.sent();
                    dexieSchemas = schema_1.getDexieHistory(storageRegisty);
                    expect(dexieSchemas).toEqual([{
                            dexieSchemaVersion: 1,
                            storexSchemaVersion: new Date(1),
                            schema: {
                                user: '++id',
                                profile: '++id, user_id',
                                email: '++id, user_id'
                            },
                        }]);
                    return [2];
            }
        });
    }); });
    it('should correctly index compound indices involving (single)ChildOf relationship fields', function () { return __awaiter(void 0, void 0, void 0, function () {
        var storageRegisty, dexieSchemas;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    storageRegisty = new registry_1.default({});
                    storageRegisty.registerCollections({
                        user: {
                            version: new Date(1),
                            fields: {
                                displayName: { type: 'string' }
                            }
                        },
                        profile: {
                            version: new Date(1),
                            fields: {
                                food: { type: 'string' }
                            },
                            relationships: [
                                { alias: 'theUser', singleChildOf: 'user', fieldName: 'user_id' }
                            ],
                            indices: [
                                { field: [{ relationship: 'theUser' }, 'food'] }
                            ]
                        },
                        email: {
                            version: new Date(1),
                            fields: {
                                address: { type: 'string' }
                            },
                            relationships: [
                                { alias: 'theUser', childOf: 'user', fieldName: 'user_id' }
                            ],
                            indices: [
                                { field: [{ relationship: 'theUser' }, 'address'] }
                            ]
                        }
                    });
                    return [4, storageRegisty.finishInitialization()];
                case 1:
                    _a.sent();
                    return [4, storageRegisty.finishInitialization()];
                case 2:
                    _a.sent();
                    dexieSchemas = schema_1.getDexieHistory(storageRegisty);
                    expect(dexieSchemas).toEqual([{
                            dexieSchemaVersion: 1,
                            storexSchemaVersion: new Date(1),
                            schema: {
                                user: '++id',
                                profile: '++id, [user_id+food]',
                                email: '++id, [user_id+address]'
                            },
                        }]);
                    return [2];
            }
        });
    }); });
});
//# sourceMappingURL=schema.test.js.map