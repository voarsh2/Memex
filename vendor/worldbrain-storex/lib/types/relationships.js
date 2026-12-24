"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isChildOfRelationship = function (relationship) {
    return !!relationship.childOf ||
        !!relationship.singleChildOf;
};
exports.getChildOfRelationshipTarget = function (relationship) {
    return relationship.singleChildOf ||
        relationship.childOf;
};
exports.isConnectsRelationship = function (relationship) {
    return !!relationship.connects;
};
exports.isConnectsCollection = function (relationships) {
    for (var _i = 0, relationships_1 = relationships; _i < relationships_1.length; _i++) {
        var relationship = relationships_1[_i];
        if (exports.isConnectsRelationship(relationship)) {
            return true;
        }
    }
    return false;
};
exports.getOtherCollectionOfConnectsRelationship = function (relationship, thisCollection) {
    return relationship.connects[relationship.connects[0] == thisCollection ? 1 : 0];
};
exports.isRelationshipReference = function (reference) { return !!reference.relationship; };
//# sourceMappingURL=relationships.js.map