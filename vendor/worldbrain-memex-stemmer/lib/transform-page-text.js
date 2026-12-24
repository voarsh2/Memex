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
var urlRegex = require('url-regex');
var sw = require("remove-stopwords");
var remove_diacritics_1 = require("./remove-diacritics");
var constants_1 = require("./constants");
var termSeparator = new RegExp(constants_1.DEFAULT_TERM_SEPARATOR.source, 'gu');
var allWhitespacesPattern = /\s+/g;
var nonWordsPattern = /[\u2000-\u206F\u2E00-\u2E7F\\!"#$%&()*+,./:;<=>?[\]^_`{|}~«»。（）ㅇ©ºø°]/gi;
var apostrophePattern = /['’]/g;
var wantedDashPattern = /(\S+)-(\S+)/g;
var unwantedDashPattern = /\s+-\s+/g;
var longWords = /\b\w{30,}\b/gi;
var randomDigits = /\b(\d{1,3}|\d{5,})\b/gi;
var urlPattern = urlRegex();
var removeUrls = function (text) {
    if (text === void 0) { text = ''; }
    return text.replace(urlPattern, ' ');
};
var removePunctuation = function (text) {
    if (text === void 0) { text = ''; }
    return text.replace(nonWordsPattern, ' ');
};
var cleanupWhitespaces = function (text) {
    if (text === void 0) { text = ''; }
    return text.replace(allWhitespacesPattern, ' ').trim();
};
exports.removeDupeWords = function (text) {
    if (text === void 0) { text = ''; }
    return __spread(new Set(text.split(termSeparator))).join(' ');
};
var removeUselessWords = function (text, lang) {
    if (text === void 0) { text = ''; }
    var oldString = text.split(termSeparator);
    var newString = sw.removeStopwords(oldString, lang);
    return newString.join(' ');
};
var combinePunctuation = function (text) {
    if (text === void 0) { text = ''; }
    return text.replace(apostrophePattern, '');
};
var splitDashes = function (text) {
    if (text === void 0) { text = ''; }
    var matches = text.match(wantedDashPattern);
    if (matches == null) {
        return text.replace(unwantedDashPattern, ' ');
    }
    var newWords = matches
        .map(function (match) { return match.split('-'); })
        .reduce(function (a, b) { return __spread(a, b); })
        .join(' ');
    return (text + " " + newWords).replace(unwantedDashPattern, ' ');
};
var removeDiacritics = function (text) {
    if (text === void 0) { text = ''; }
    return remove_diacritics_1.default(text);
};
var removeRandomDigits = function (text) {
    if (text === void 0) { text = ''; }
    return text.replace(randomDigits, ' ');
};
var removeLongWords = function (text) {
    if (text === void 0) { text = ''; }
    return text.replace(longWords, ' ');
};
function transform(_a) {
    var _b = _a.text, text = _b === void 0 ? '' : _b, _c = _a.lang, lang = _c === void 0 ? 'en' : _c;
    if (!text.trim().length) {
        return { text: text, lenAfter: 0, lenBefore: 0 };
    }
    var searchableText = text.toLocaleLowerCase.call(text, lang);
    searchableText = removeUrls(searchableText);
    searchableText = combinePunctuation(searchableText);
    searchableText = splitDashes(searchableText);
    searchableText = removeDiacritics(searchableText);
    searchableText = removePunctuation(searchableText);
    searchableText = exports.removeDupeWords(searchableText);
    searchableText = removeRandomDigits(searchableText);
    searchableText = removeUselessWords(searchableText, lang);
    searchableText = cleanupWhitespaces(searchableText);
    searchableText = removeLongWords(searchableText);
    return {
        text: searchableText,
        lenBefore: text.length,
        lenAfter: searchableText.length,
    };
}
exports.default = transform;
//# sourceMappingURL=transform-page-text.js.map