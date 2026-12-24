"use strict";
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
Object.defineProperty(exports, "__esModule", { value: true });
var expect = require("expect");
var _1 = require("./");
var DATA = require("./index.test.data");
function testExtractTerms(_a) {
    var input = _a.input, _b = _a.output, output = _b === void 0 ? DATA.EXPECTED_TERMS : _b;
    var result = _1.default(input);
    expect(result).toEqual(new Set(output));
}
describe('Search index pipeline', function () {
    it('should extract terms', function () {
        testExtractTerms({
            input: 'very often the people forget to optimize important code',
        });
    });
    it('should extract terms removing URLs', function () {
        testExtractTerms({
            input: 'very often the people (https://thepeople.com) forget to optimize important code',
        });
    });
    it('should extract terms combining punctuation', function () {
        testExtractTerms({
            input: "very often people's forget to optimize important code",
            output: ['peoples', 'forget', 'optimize', 'important', 'code'],
        });
    });
    it('should extract terms removing diacritics', function () {
        testExtractTerms({
            input: 'very often the péople forget to óptimize important code',
        });
    });
    it('should extract terms normalizing weird spaces', function () {
        testExtractTerms({
            input: "very often\u2007the people\u202Fforget to optimize important\u00A0code",
        });
    });
    it('should extract terms _including_ words with numbers', function () {
        testExtractTerms({
            input: 'very often the people (like Punkdude123) forget to optimize important code',
            output: __spread(DATA.EXPECTED_TERMS, ['punkdude123']),
        });
    });
    it('should extract terms _including_ emails', function () {
        testExtractTerms({
            input: 'very often the people (punkdude123@gmail.com) forget to optimize important code',
            output: __spread(DATA.EXPECTED_TERMS, ['punkdude123@gmail']),
        });
    });
    it('should extract terms _including_ words found in "dash-words"', function () {
        testExtractTerms({
            input: 'very often the people forget to optimize important-ass code, important-ass-code, and important ass-code',
            output: __spread(DATA.EXPECTED_TERMS, [
                'important-ass-code',
                'important-ass',
                'ass-code',
                'ass',
            ]),
        });
    });
    it('should extract terms ignoring - spaced - hyphens', function () {
        testExtractTerms({
            input: 'very   -   often -   the - people forget - to - optimize important code',
            output: DATA.EXPECTED_TERMS,
        });
    });
    it('should extract terms removing useless whitespace', function () {
        testExtractTerms({
            input: 'very often the people forget to optimize important code',
        });
    });
    it('should extract terms removing random digits', function () {
        testExtractTerms({
            input: 'very often the 5 people forget to optimize important code',
        });
        testExtractTerms({
            input: 'very often the 555 people forget to optimize important code',
        });
        testExtractTerms({
            input: 'very often the 5555 people forget to optimize important code',
            output: [
                '5555',
                'people',
                'forget',
                'optimize',
                'important',
                'code',
            ],
        });
        testExtractTerms({
            input: 'very often the 555555 people forget to optimize important code',
        });
    });
    it('should extract terms removing long words', function () {
        testExtractTerms({
            input: 'very often the hippopotomonstrosesquippedaliophobic people forget to optimize important code',
        });
    });
    it('should extract terms _including_ words with many consonants', function () {
        testExtractTerms({
            input: 'very often the people from Vrchlabí forget to optimize important code',
            output: __spread(DATA.EXPECTED_TERMS, ['vrchlabi']),
        });
    });
    it('should extract terms removing duplicate words', function () {
        testExtractTerms({
            input: 'very often the people forget to people optimize important code',
        });
    });
});
//# sourceMappingURL=index.test.js.map