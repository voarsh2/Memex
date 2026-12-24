"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isDetailedPublicMethodValue = function (arg) { return !!arg['type']; };
exports.ensureDetailedPublicMethodValue = function (arg) {
    return exports.isDetailedPublicMethodValue(arg) ? arg : { type: arg };
};
exports.isPublicMethodArrayType = function (valueType) {
    return !!valueType['array'];
};
exports.isPublicMethodObjectType = function (valueType) {
    return !!valueType['object'];
};
exports.isPublicMethodCollectionType = function (valueType) {
    return !!valueType['collection'];
};
//# sourceMappingURL=methods.js.map