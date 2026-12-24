"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.EXPECTED_TERMS = [
    'people',
    'forget',
    'optimize',
    'important',
    'code',
];
exports.PAGE_1 = {
    url: 'https://www.test.com/test',
    content: {
        fullText: 'the wild fox jumped over the hairy red hen',
        title: 'test page',
    },
};
exports.EXPECTED_OUTPUT = {
    domain: 'test.com',
    fullTitle: exports.PAGE_1.content.title,
    fullUrl: exports.PAGE_1.url,
    text: exports.PAGE_1.content.fullText,
    tags: [],
    terms: ['wild', 'fox', 'jumped', 'hairy', 'red', 'hen'],
    urlTerms: ['test'],
};
//# sourceMappingURL=index.test.data.js.map