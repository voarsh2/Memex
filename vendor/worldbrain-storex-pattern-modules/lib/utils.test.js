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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
var expect_1 = __importDefault(require("expect"));
var utils_1 = require("./utils");
var TEST_STORAGE_COLLECTIONS = function (options) { return (__assign({ foo: {
        history: [
            {
                version: new Date('2019-01-01'),
                fields: {
                    spam: { type: 'text' },
                },
            },
            {
                version: new Date('2019-03-03'),
                fields: {
                    spam: { type: 'text' },
                    eggs: { type: 'text' },
                },
            },
        ],
        version: new Date('2019-05-05'),
        fields: {
            spam: { type: 'text' },
            eggs: { type: 'text' },
        },
    } }, (!options.withSecondCollection ? {} : {
    bar: __assign(__assign({}, (!options.withSecondCollectionHistory ? {} : {
        history: [
            {
                version: new Date('2019-01-01'),
                fields: {
                    something: { type: 'text' },
                },
            }
        ]
    })), { version: new Date('2019-03-03'), fields: {
            something: { type: 'text' },
            other: { type: 'text' }
        } })
}))); };
describe('Collection version mapping', function () {
    it('should work', function () {
        var testCollections = TEST_STORAGE_COLLECTIONS({ withSecondCollection: false });
        expect_1.default(utils_1.mapCollectionVersions({
            collectionDefinitions: testCollections,
            mappings: [
                {
                    moduleVersion: new Date('2019-01-01'),
                    applicationVersion: new Date('2019-02-02'),
                },
                {
                    moduleVersion: new Date('2019-03-03'),
                    applicationVersion: new Date('2019-04-04'),
                },
                {
                    moduleVersion: new Date('2019-05-05'),
                    applicationVersion: new Date('2019-06-06'),
                },
            ],
        })).toEqual({
            foo: __assign(__assign({}, testCollections.foo), { version: new Date('2019-06-06'), history: [
                    __assign(__assign({}, testCollections.foo.history[0]), { version: new Date('2019-02-02') }),
                    __assign(__assign({}, testCollections.foo.history[1]), { version: new Date('2019-04-04') }),
                ] })
        });
    });
    it('should ignore collection history from before the module was used in the application', function () {
        var testCollections = TEST_STORAGE_COLLECTIONS({ withSecondCollection: false });
        expect_1.default(utils_1.mapCollectionVersions({
            collectionDefinitions: testCollections,
            mappings: [
                {
                    moduleVersion: new Date('2019-03-03'),
                    applicationVersion: new Date('2019-04-04'),
                },
                {
                    moduleVersion: new Date('2019-05-05'),
                    applicationVersion: new Date('2019-06-06'),
                },
            ],
        })).toEqual({
            foo: __assign(__assign({}, testCollections.foo), { version: new Date('2019-06-06'), history: [
                    __assign(__assign({}, testCollections.foo.history[1]), { version: new Date('2019-04-04') }),
                ] }),
        });
    });
    it("should pick the latest version of collections if they don't have versions after the minimal date", function () {
        var testCollections = TEST_STORAGE_COLLECTIONS({ withSecondCollection: true });
        expect_1.default(utils_1.mapCollectionVersions({
            collectionDefinitions: testCollections,
            mappings: [
                {
                    moduleVersion: new Date('2019-05-05'),
                    applicationVersion: new Date('2019-06-06'),
                },
            ],
        })).toEqual({
            foo: __assign(__assign({}, testCollections.foo), { version: new Date('2019-06-06'), history: [] }),
            bar: __assign(__assign({}, testCollections.bar), { history: [], version: new Date('2019-06-06') })
        });
    });
    it("should pick only the latest version of collections if they don't have versions after the minimal date and there are multiple versions available", function () {
        var testCollections = TEST_STORAGE_COLLECTIONS({ withSecondCollection: true, withSecondCollectionHistory: true });
        expect_1.default(utils_1.mapCollectionVersions({
            collectionDefinitions: testCollections,
            mappings: [
                {
                    moduleVersion: new Date('2019-05-05'),
                    applicationVersion: new Date('2019-06-06'),
                },
            ],
        })).toEqual({
            foo: __assign(__assign({}, testCollections.foo), { version: new Date('2019-06-06'), history: [] }),
            bar: __assign(__assign({}, testCollections.bar), { history: [], version: new Date('2019-06-06') })
        });
    });
});
//# sourceMappingURL=utils.test.js.map