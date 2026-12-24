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
Object.defineProperty(exports, "__esModule", { value: true });
var expect = require("expect");
var object_cleaning_1 = require("./object-cleaning");
var schema_1 = require("./schema");
var simpleStemmer = function (text) { return new Set(text.split(' ')); };
var stemmerSelector = function () { return simpleStemmer; };
var expectedTerms = ['this', 'is', 'some', 'test', 'text'];
function setupTest() {
    var options = {
        stemmerSelector: stemmerSelector,
        collectionDefinition: {
            version: new Date(),
            fields: {
                text: { type: 'text', _index: 0 },
            },
            indices: [{ field: 'text' }]
        },
    };
    var object = { text: 'this is some test text' };
    var fullTextField = schema_1.getTermsIndex('text');
    return { options: options, object: object, fullTextField: fullTextField };
}
describe('Object cleaning/pre-processing', function () {
    it('should derive full-text fields for text fields on creation', function () {
        var _a = setupTest(), options = _a.options, object = _a.object, fullTextField = _a.fullTextField;
        expect(object[fullTextField]).toBeUndefined();
        object_cleaning_1._cleanFullTextIndexFieldsForWrite({ purpose: 'create' })(object, options);
        expect(object[fullTextField]).not.toBeUndefined();
        expect(object[fullTextField]).toEqual(expectedTerms);
    });
    it('should derive full-text fields for text fields on update', function () {
        var _a = setupTest(), options = _a.options, object = _a.object, fullTextField = _a.fullTextField;
        expect(object[fullTextField]).toBeUndefined();
        object_cleaning_1._cleanFullTextIndexFieldsForWrite({ purpose: 'update' })(object, options);
        expect(object[fullTextField]).not.toBeUndefined();
        expect(object[fullTextField]).toEqual(expectedTerms);
    });
    it('should _not_ derive full-text fields for text fields on updates including that field', function () {
        var _a;
        var _b = setupTest(), options = _b.options, object = _b.object, fullTextField = _b.fullTextField;
        var extendedObject = __assign(__assign({}, object), (_a = {}, _a[fullTextField] = ['some', 'text'], _a));
        object_cleaning_1._cleanFullTextIndexFieldsForWrite({ purpose: 'update' })(extendedObject, options);
        expect(extendedObject.text).toEqual(object.text);
        expect(extendedObject[fullTextField]).not.toEqual(expectedTerms);
        expect(extendedObject[fullTextField]).toEqual(['some', 'text']);
    });
});
//# sourceMappingURL=object-cleaning.test.js.map