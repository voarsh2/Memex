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
var __values = (this && this.__values) || function(o) {
    var s = typeof Symbol === "function" && Symbol.iterator, m = s && o[s], i = 0;
    if (m) return m.call(o);
    if (o && typeof o.length === "number") return {
        next: function () {
            if (o && i >= o.length) o = void 0;
            return { value: o && o[i++], done: !o };
        }
    };
    throw new TypeError(s ? "Object is not iterable." : "Symbol.iterator is not defined.");
};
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
var types_1 = require("@worldbrain/storex/lib/types");
exports.getTermsIndex = function (fieldName) { return "_" + fieldName + "_terms"; };
function getDexieHistory(storageRegistry) {
    var e_1, _a;
    var collections = {};
    var versions = [];
    var dexieVersion = 0;
    try {
        for (var _b = __values(storageRegistry.getSchemaHistory()), _c = _b.next(); !_c.done; _c = _b.next()) {
            var _d = _c.value, versionCollections = _d.collections, storexSchemaVersion = _d.version;
            Object.assign(collections, versionCollections);
            versions.push(__assign(__assign({}, getDexieSchema(collections)), { dexieSchemaVersion: ++dexieVersion, storexSchemaVersion: storexSchemaVersion }));
        }
    }
    catch (e_1_1) { e_1 = { error: e_1_1 }; }
    finally {
        try {
            if (_c && !_c.done && (_a = _b.return)) _a.call(_b);
        }
        finally { if (e_1) throw e_1.error; }
    }
    return versions;
}
exports.getDexieHistory = getDexieHistory;
function getDexieSchema(collections) {
    var schema = {};
    Object.entries(collections).forEach(function (_a) {
        var _b = __read(_a, 2), collectionName = _b[0], collectionDef = _b[1];
        schema[collectionName] = convertIndexToDexieExps(collectionDef);
    });
    return {
        schema: schema,
    };
}
function convertIndexToDexieExps(_a) {
    var collection = _a.name, fields = _a.fields, indices = _a.indices, relationshipsByAlias = _a.relationshipsByAlias;
    var fieldNameFromRelationshipReference = function (reference) {
        var relationship = relationshipsByAlias[reference.relationship];
        if (!relationship) {
            throw new Error("You tried to create an index in collection\n                '" + collection + "' on non-existing relationship '" + reference.relationship + "'");
        }
        if (types_1.isChildOfRelationship(relationship)) {
            return relationship.fieldName;
        }
        else if (types_1.isConnectsRelationship(relationship)) {
            return relationship.fieldNames;
        }
        else {
            throw new Error("Unsupported relationship index in collection '" + name + "'");
        }
    };
    return (indices ? __spread(indices) : [])
        .sort(function (_a) {
        var pk = _a.pk;
        return (pk ? -1 : 1);
    })
        .map(function (indexDef) {
        var e_2, _a;
        if (indexDef.field instanceof Array) {
            var fieldNames = [];
            try {
                for (var _b = __values(indexDef.field), _c = _b.next(); !_c.done; _c = _b.next()) {
                    var field = _c.value;
                    if (types_1.isRelationshipReference(field)) {
                        var fieldName_1 = fieldNameFromRelationshipReference(field);
                        if (fieldName_1 instanceof Array) {
                            throw new Error("Cannot create a compound index involving a 'connects' relationship");
                        }
                        fieldNames.push(fieldName_1);
                    }
                    else {
                        fieldNames.push(field);
                    }
                }
            }
            catch (e_2_1) { e_2 = { error: e_2_1 }; }
            finally {
                try {
                    if (_c && !_c.done && (_a = _b.return)) _a.call(_b);
                }
                finally { if (e_2) throw e_2.error; }
            }
            return "[" + fieldNames.join('+') + "]";
        }
        if (!types_1.isRelationshipReference(indexDef.field) && fields[indexDef.field].type === 'text') {
            var fullTextField = indexDef.fullTextIndexName ||
                exports.getTermsIndex(indexDef.field);
            return "*" + fullTextField;
        }
        var fieldName = types_1.isRelationshipReference(indexDef.field)
            ? fieldNameFromRelationshipReference(indexDef.field)
            : indexDef.field;
        var listPrefix = indexDef.unique ? '&' : '';
        listPrefix = indexDef.pk && (indexDef.autoInc || fields[indexDef.field].type === 'auto-pk') ? '++' : listPrefix;
        return "" + listPrefix + fieldName;
    })
        .join(', ');
}
//# sourceMappingURL=schema.js.map