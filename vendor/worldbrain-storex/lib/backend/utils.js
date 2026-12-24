"use strict";
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : new P(function (resolve) { resolve(result.value); }).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __generator = (this && this.__generator) || function (thisArg, body) {
    var _ = { label: 0, sent: function() { if (t[0] & 1) throw t[1]; return t[1]; }, trys: [], ops: [] }, f, y, t, g;
    return g = { next: verb(0), "throw": verb(1), "return": verb(2) }, typeof Symbol === "function" && (g[Symbol.iterator] = function() { return this; }), g;
    function verb(n) { return function (v) { return step([n, v]); }; }
    function step(op) {
        if (f) throw new TypeError("Generator is already executing.");
        while (_) try {
            if (f = 1, y && (t = op[0] & 2 ? y["return"] : op[0] ? y["throw"] || ((t = y["return"]) && t.call(y), 0) : y.next) && !(t = t.call(y, op[1])).done) return t;
            if (y = 0, t) op = [op[0] & 2, t.value];
            switch (op[0]) {
                case 0: case 1: t = op; break;
                case 4: _.label++; return { value: op[1], done: false };
                case 5: _.label++; y = op[1]; op = [0]; continue;
                case 7: op = _.ops.pop(); _.trys.pop(); continue;
                default:
                    if (!(t = _.trys, t = t.length > 0 && t[t.length - 1]) && (op[0] === 6 || op[0] === 2)) { _ = 0; continue; }
                    if (op[0] === 3 && (!t || (op[1] > t[0] && op[1] < t[3]))) { _.label = op[1]; break; }
                    if (op[0] === 6 && _.label < t[1]) { _.label = t[1]; t = op; break; }
                    if (t && _.label < t[2]) { _.label = t[2]; _.ops.push(op); break; }
                    if (t[2]) _.ops.pop();
                    _.trys.pop(); continue;
            }
            op = body.call(thisArg, _);
        } catch (e) { op = [6, e]; y = 0; } finally { f = t = 0; }
        if (op[0] & 5) throw op[1]; return { value: op[0] ? op[1] : void 0, done: true };
    }
};
Object.defineProperty(exports, "__esModule", { value: true });
var pickBy = require('lodash/fp/pickBy');
var types_1 = require("../types");
function augmentCreateObject(rawCreateObject, _a) {
    var _this = this;
    var registry = _a.registry;
    var augmentedPutObject = function (collection, object, options) { return __awaiter(_this, void 0, void 0, function () {
        var collectionDefinition, lonelyObject, relationshipAlias, relationship, value, insertedObject, _a, _b, _i, reverseRelationshipAlias, reverseRelationship, objectsToCreate, otherCollection, _c, objectsToCreate_1, objectToCreate, insertedChild;
        var _this = this;
        return __generator(this, function (_d) {
            switch (_d.label) {
                case 0:
                    collectionDefinition = registry.collections[collection];
                    if (!collectionDefinition) {
                        throw new Error("Unknown collection: " + collection);
                    }
                    lonelyObject = pickBy(function (value, key) {
                        return !collectionDefinition.reverseRelationshipsByAlias[key];
                    }, object);
                    for (relationshipAlias in collectionDefinition.relationshipsByAlias) {
                        relationship = collectionDefinition.relationshipsByAlias[relationshipAlias];
                        if (!types_1.isChildOfRelationship(relationship)) {
                            continue;
                        }
                        value = lonelyObject[relationshipAlias];
                        if (value.id) {
                            lonelyObject[relationshipAlias] = value.id;
                        }
                    }
                    return [4, Promise.all(collectionDefinition.fieldsWithCustomType.map(function (fieldName) { return __awaiter(_this, void 0, void 0, function () {
                            var fieldDef, _a, _b;
                            return __generator(this, function (_c) {
                                switch (_c.label) {
                                    case 0:
                                        fieldDef = collectionDefinition.fields[fieldName];
                                        _a = lonelyObject;
                                        _b = fieldName;
                                        return [4, fieldDef.fieldObject.prepareForStorage(lonelyObject[fieldName])];
                                    case 1:
                                        _a[_b] = _c.sent();
                                        return [2];
                                }
                            });
                        }); }))];
                case 1:
                    _d.sent();
                    return [4, rawCreateObject(collection, lonelyObject, options)];
                case 2:
                    insertedObject = (_d.sent()).object;
                    _a = [];
                    for (_b in collectionDefinition.reverseRelationshipsByAlias)
                        _a.push(_b);
                    _i = 0;
                    _d.label = 3;
                case 3:
                    if (!(_i < _a.length)) return [3, 10];
                    reverseRelationshipAlias = _a[_i];
                    reverseRelationship = collectionDefinition.reverseRelationshipsByAlias[reverseRelationshipAlias];
                    if (!types_1.isChildOfRelationship(reverseRelationship)) return [3, 8];
                    objectsToCreate = object[reverseRelationshipAlias];
                    if (!objectsToCreate) {
                        return [3, 9];
                    }
                    if (reverseRelationship.single) {
                        objectsToCreate = [objectsToCreate];
                    }
                    if (!reverseRelationship.single) {
                        insertedObject[reverseRelationshipAlias] = [];
                    }
                    otherCollection = reverseRelationship.sourceCollection;
                    _c = 0, objectsToCreate_1 = objectsToCreate;
                    _d.label = 4;
                case 4:
                    if (!(_c < objectsToCreate_1.length)) return [3, 7];
                    objectToCreate = objectsToCreate_1[_c];
                    objectToCreate[reverseRelationship.alias] = insertedObject[collectionDefinition.pkIndex];
                    return [4, augmentedPutObject(otherCollection, objectToCreate)];
                case 5:
                    insertedChild = (_d.sent()).object;
                    if (reverseRelationship.single) {
                        insertedObject[reverseRelationshipAlias] = insertedChild;
                    }
                    else {
                        insertedObject[reverseRelationshipAlias].push(insertedChild);
                    }
                    _d.label = 6;
                case 6:
                    _c++;
                    return [3, 4];
                case 7: return [3, 9];
                case 8:
                    if (types_1.isConnectsRelationship(reverseRelationship)) {
                        if (object[reverseRelationshipAlias]) {
                            throw new Error('Sorry, creating connects relationships through put is not supported yet  :(');
                        }
                    }
                    _d.label = 9;
                case 9:
                    _i++;
                    return [3, 3];
                case 10: return [2, { object: insertedObject }];
            }
        });
    }); };
    return augmentedPutObject;
}
exports.augmentCreateObject = augmentCreateObject;
//# sourceMappingURL=utils.js.map