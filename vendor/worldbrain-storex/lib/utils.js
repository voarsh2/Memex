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
var __spreadArrays = (this && this.__spreadArrays) || function () {
    for (var s = 0, i = 0, il = arguments.length; i < il; i++) s += arguments[i].length;
    for (var r = Array(s), k = 0, i = 0; i < il; i++)
        for (var a = arguments[i], j = 0, jl = a.length; j < jl; j++, k++)
            r[k] = a[j];
    return r;
};
Object.defineProperty(exports, "__esModule", { value: true });
var pickBy = require('lodash/fp/pickBy');
var types_1 = require("./types");
var internalPluralize = require('pluralize');
function pluralize(singular) {
    return internalPluralize(singular);
}
exports.pluralize = pluralize;
function dissectCreateObjectOperation(operationDefinition, registry, options) {
    if (options === void 0) { options = {}; }
    var objectsByPlaceholder = {};
    options.generatePlaceholder = options.generatePlaceholder || (function () {
        var placeholdersCreated = 0;
        return function () { return ++placeholdersCreated; };
    })();
    var dissect = function (collection, object, relations, path) {
        var _a;
        if (relations === void 0) { relations = {}; }
        if (path === void 0) { path = []; }
        var collectionDefinition = registry.collections[collection];
        if (!collectionDefinition) {
            throw new Error("Unknown collection: " + collection);
        }
        var lonelyObject = pickBy(function (value, key) {
            return !collectionDefinition.reverseRelationshipsByAlias[key];
        }, object);
        var placeholder = options.generatePlaceholder();
        objectsByPlaceholder[placeholder] = lonelyObject;
        var dissection = [
            {
                placeholder: placeholder,
                collection: collection,
                path: path,
                object: lonelyObject,
                relations: relations,
            }
        ];
        for (var reverseRelationshipAlias in collectionDefinition.reverseRelationshipsByAlias) {
            var toCreate = object[reverseRelationshipAlias];
            if (!toCreate) {
                continue;
            }
            var reverseRelationship = collectionDefinition.reverseRelationshipsByAlias[reverseRelationshipAlias];
            if (types_1.isChildOfRelationship(reverseRelationship)) {
                if (reverseRelationship.single) {
                    toCreate = [toCreate];
                }
                var childCount = 0;
                for (var _i = 0, toCreate_1 = toCreate; _i < toCreate_1.length; _i++) {
                    var objectToCreate = toCreate_1[_i];
                    var childPath = [reverseRelationshipAlias];
                    if (!reverseRelationship.single) {
                        childPath.push(childCount);
                        childCount += 1;
                    }
                    dissection.push.apply(dissection, dissect(reverseRelationship.sourceCollection, objectToCreate, (_a = {}, _a[reverseRelationship.alias] = placeholder, _a), __spreadArrays(path, childPath)));
                }
            }
            else if (types_1.isConnectsRelationship(reverseRelationship)) {
                if (object[reverseRelationshipAlias]) {
                    throw new Error('Sorry, creating connects relationships through put is not supported yet  :(');
                }
            }
            else {
                throw new Error("Sorry, but I have no idea what kind of relationship you're trying to create");
            }
        }
        return dissection;
    };
    return { objects: dissect(operationDefinition.collection, operationDefinition.args) };
}
exports.dissectCreateObjectOperation = dissectCreateObjectOperation;
function convertCreateObjectDissectionToBatch(dissection) {
    var converted = [];
    for (var _i = 0, _a = dissection.objects; _i < _a.length; _i++) {
        var step = _a[_i];
        converted.push({
            operation: 'createObject',
            collection: step.collection,
            placeholder: step.placeholder.toString(),
            args: step.object,
            replace: Object.entries(step.relations).map(function (_a) {
                var key = _a[0], value = _a[1];
                return ({
                    path: key,
                    placeholder: value.toString()
                });
            })
        });
    }
    return converted;
}
exports.convertCreateObjectDissectionToBatch = convertCreateObjectDissectionToBatch;
function reconstructCreatedObjectFromBatchResult(args) {
    for (var _i = 0, _a = args.operationDissection.objects; _i < _a.length; _i++) {
        var step = _a[_i];
        var collectionDefiniton = args.storageRegistry.collections[args.collection];
        var pkIndex = collectionDefiniton.pkIndex;
        setIn(args.object, __spreadArrays(step.path, [pkIndex]), args.batchResultInfo[step.placeholder].object[pkIndex]);
    }
}
exports.reconstructCreatedObjectFromBatchResult = reconstructCreatedObjectFromBatchResult;
function setIn(obj, path, value) {
    for (var _i = 0, _a = path.slice(0, -1); _i < _a.length; _i++) {
        var part = _a[_i];
        obj = obj[part];
    }
    obj[path.slice(-1)[0]] = value;
}
exports.setIn = setIn;
function getObjectPk(object, collection, registry) {
    var pkIndex = registry.collections[collection].pkIndex;
    if (typeof pkIndex === 'string') {
        return object[pkIndex];
    }
    if (types_1.isRelationshipReference(pkIndex)) {
        throw new Error("Getting object PKs of objects with relationships as PKs is not supported yet");
    }
    var pk = [];
    for (var _i = 0, pkIndex_1 = pkIndex; _i < pkIndex_1.length; _i++) {
        var indexField = pkIndex_1[_i];
        if (typeof indexField === 'string') {
            pk.push(object[indexField]);
        }
        else {
            throw new Error("getObject() called with relationship as pk, which is not supported yet.");
        }
    }
    return pk;
}
exports.getObjectPk = getObjectPk;
function getObjectWithoutPk(object, collection, registry) {
    object = __assign({}, object);
    var pkIndex = registry.collections[collection].pkIndex;
    if (typeof pkIndex === 'string') {
        delete object[pkIndex];
        return object;
    }
    if (types_1.isRelationshipReference(pkIndex)) {
        throw new Error("Getting objects without PKs of objects with relationships as PKs is not supported yet");
    }
    for (var _i = 0, pkIndex_2 = pkIndex; _i < pkIndex_2.length; _i++) {
        var indexField = pkIndex_2[_i];
        if (typeof indexField === 'string') {
            delete object[indexField];
        }
        else {
            throw new Error("getObject() called with relationship as pk, which is not supported yet.");
        }
    }
    return object;
}
exports.getObjectWithoutPk = getObjectWithoutPk;
function setObjectPk(object, pk, collection, registry) {
    var collectionDefinition = registry.collections[collection];
    if (!collectionDefinition) {
        throw new Error("Could not find collection definition for '" + collection + "'");
    }
    var pkIndex = collectionDefinition.pkIndex;
    if (typeof pkIndex === 'string') {
        object[pkIndex] = pk;
        return object;
    }
    if (types_1.isRelationshipReference(pkIndex)) {
        throw new Error("Setting object PKs of objects with relationships as PKs is not supported yet");
    }
    var indexFieldIdx = 0;
    for (var _i = 0, pkIndex_3 = pkIndex; _i < pkIndex_3.length; _i++) {
        var indexField = pkIndex_3[_i];
        if (typeof indexField === 'string') {
            object[indexField] = pk[indexFieldIdx++];
        }
        else {
            throw new Error("setObjectPk() called with relationship as pk, which is not supported yet.");
        }
    }
    return object;
}
exports.setObjectPk = setObjectPk;
//# sourceMappingURL=utils.js.map