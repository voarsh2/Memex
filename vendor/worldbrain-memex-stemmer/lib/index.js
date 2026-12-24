"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
var constants_1 = require("./constants");
var transform_page_text_1 = require("./transform-page-text");
function extractTerms(text) {
    if (!text || !text.length) {
        return new Set();
    }
    var transformedText = transform_page_text_1.default({ text: text }).text;
    if (!transformedText || !transformedText.length) {
        return new Set();
    }
    return new Set(exports.extractContent(transformedText, {
        separator: constants_1.DEFAULT_TERM_SEPARATOR,
    }));
}
exports.default = extractTerms;
exports.extractContent = function (content, _a) {
    var _b = _a.separator, separator = _b === void 0 ? constants_1.DEFAULT_TERM_SEPARATOR : _b;
    return content
        .split(separator)
        .map(function (word) { return word.toLowerCase(); })
        .filter(function (term) { return term.length; });
};
//# sourceMappingURL=index.js.map