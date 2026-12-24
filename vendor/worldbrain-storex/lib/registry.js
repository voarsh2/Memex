"use strict";
var __extends = (this && this.__extends) || (function () {
    var extendStatics = function (d, b) {
        extendStatics = Object.setPrototypeOf ||
            ({ __proto__: [] } instanceof Array && function (d, b) { d.__proto__ = b; }) ||
            function (d, b) { for (var p in b) if (b.hasOwnProperty(p)) d[p] = b[p]; };
        return extendStatics(d, b);
    };
    return function (d, b) {
        extendStatics(d, b);
        function __() { this.constructor = d; }
        d.prototype = b === null ? Object.create(b) : (__.prototype = b.prototype, new __());
    };
})();
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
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
var events_1 = require("events");
var fromPairs = require('lodash/fromPairs');
var sortBy = require('lodash/sortBy');
var pluralize = require('pluralize');
var relationships_1 = require("./types/relationships");
var fields_1 = require("./fields");
var StorageRegistry = (function (_super) {
    __extends(StorageRegistry, _super);
    function StorageRegistry(_a) {
        var fieldTypes = (_a === void 0 ? {} : _a).fieldTypes;
        var _this = _super.call(this) || this;
        _this.collections = {};
        _this._collectionsByVersion = {};
        _this._collectionVersionMap = {};
        _this.fieldTypes = fieldTypes || new fields_1.FieldTypeRegistry();
        return _this;
    }
    StorageRegistry.prototype.registerCollection = function (name, defs) {
        var _this = this;
        if (!(defs instanceof Array)) {
            defs = [defs];
        }
        defs.sort(function (def) { return def.version.getTime(); }).forEach(function (def) {
            _this.collections[name] = def;
            def.name = name;
            def.indices = def.indices || [];
            _this._preprocessFieldTypes(def);
            _this._autoAssignCollectionPk(def);
            _this._preprocessCollectionRelationships(name, def);
            _this._preprocessCollectionIndices(name, def);
            var version = def.version.getTime();
            _this._collectionsByVersion[version] =
                _this._collectionsByVersion[version] || [];
            _this._collectionsByVersion[version].push(def);
            _this._collectionVersionMap[version] = _this._collectionVersionMap[version] || {};
            _this._collectionVersionMap[version][name] = def;
        });
        this.emit('registered-collection', { collection: this.collections[name] });
    };
    StorageRegistry.prototype.registerCollections = function (collections) {
        for (var _i = 0, _a = Object.entries(collections); _i < _a.length; _i++) {
            var _b = _a[_i], name_1 = _b[0], def = _b[1];
            this.registerCollection(name_1, def);
        }
    };
    StorageRegistry.prototype.finishInitialization = function () {
        return __awaiter(this, void 0, void 0, function () {
            var _this = this;
            return __generator(this, function (_a) {
                this._connectReverseRelationships();
                return [2, Promise.all(this.listeners('initialized').map(function (list) { return list.call(_this); })).then(function () { })];
            });
        });
    };
    Object.defineProperty(StorageRegistry.prototype, "collectionVersionMap", {
        get: function () {
            this._deprecationWarning('StorageRegistry.collectionVersionMap is deprecated, use StorageRegistry.getCollectionsByVersion() instead');
            return this._collectionVersionMap;
        },
        enumerable: true,
        configurable: true
    });
    StorageRegistry.prototype.getCollectionsByVersion = function (targetVersion) {
        var collections = {};
        for (var _i = 0, _a = Object.values(this.collectionVersionMap); _i < _a.length; _i++) {
            var collectionDefinitions = _a[_i];
            for (var _b = 0, _c = Object.entries(collectionDefinitions); _b < _c.length; _b++) {
                var _d = _c[_b], collectionName = _d[0], collectionDefinition = _d[1];
                var savedCollectionDefinition = collections[collectionName];
                if (!savedCollectionDefinition || (collectionDefinition.version.getTime() > savedCollectionDefinition.version.getTime())) {
                    if (collectionDefinition.version.getTime() <= targetVersion.getTime()) {
                        collections[collectionName] = collectionDefinition;
                    }
                }
            }
        }
        return collections;
    };
    Object.defineProperty(StorageRegistry.prototype, "collectionsByVersion", {
        get: function () {
            this._deprecationWarning('StorageRegistry.collectionsByVersion is deprecated, use StorageRegistry.getSchemaHistory() instead');
            return this._collectionsByVersion;
        },
        enumerable: true,
        configurable: true
    });
    StorageRegistry.prototype.getSchemaHistory = function () {
        var entries = Object.entries(this._collectionsByVersion);
        var sorted = sortBy(entries, function (_a) {
            var version = _a[0];
            return parseInt(version);
        });
        return sorted.map(function (_a) {
            var version = _a[0], collectionsArray = _a[1];
            var collections = fromPairs(collectionsArray.map(function (collection) { return [collection.name, collection]; }));
            return { version: new Date(parseInt(version)), collections: collections };
        });
    };
    StorageRegistry.prototype._preprocessFieldTypes = function (def) {
        var _this = this;
        def.fieldsWithCustomType = [];
        var fields = def.fields;
        Object.entries(fields).forEach(function (_a) {
            var fieldName = _a[0], fieldDef = _a[1];
            var FieldType = _this.fieldTypes.fieldTypes[fieldDef.type];
            if (!FieldType) {
                return;
            }
            fieldDef.fieldObject = new FieldType();
            def.fieldsWithCustomType.push(fieldName);
        });
    };
    StorageRegistry.prototype._preprocessCollectionIndices = function (collectionName, def) {
        var flagField = function (fieldName, indexDefIndex) {
            if (!def.fields[fieldName]) {
                throw new Error("Flagging field " + fieldName + " of collection " + collectionName + " as index, but field does not exist");
            }
            def.fields[fieldName]._index = indexDefIndex;
        };
        var flagIndexSourceField = function (indexSource, indexDefIndex) {
            if (typeof indexSource === 'string') {
                flagField(indexSource, indexDefIndex);
            }
        };
        var indices = def.indices || [];
        indices.forEach(function (indexDef, indexDefIndex) {
            var indexSourceFields = indexDef.field;
            if (indexSourceFields instanceof Array) {
                indexSourceFields.forEach(function (indexSource) { flagIndexSourceField(indexSource, indexDefIndex); });
            }
            else {
                flagIndexSourceField(indexSourceFields, indexDefIndex);
            }
        });
    };
    StorageRegistry.prototype._autoAssignCollectionPk = function (def) {
        var indices = def.indices || [];
        indices.forEach(function (_a, indexDefIndex) {
            var indexSourceFields = _a.field, isPk = _a.pk;
            if (isPk) {
                def.pkIndex = indexSourceFields;
            }
        });
        if (!def.pkIndex) {
            indices.unshift({ field: 'id', pk: true });
            def.pkIndex = 'id';
        }
        if (typeof def.pkIndex === 'string' && !def.fields[def.pkIndex]) {
            def.fields[def.pkIndex] = { type: 'auto-pk' };
        }
    };
    StorageRegistry.prototype._preprocessCollectionRelationships = function (name, def) {
        def.relationships = def.relationships || [];
        def.relationshipsByAlias = {};
        def.reverseRelationshipsByAlias = {};
        for (var _i = 0, _a = def.relationships; _i < _a.length; _i++) {
            var relationship = _a[_i];
            if (relationships_1.isConnectsRelationship(relationship)) {
                relationship.aliases = relationship.aliases || relationship.connects;
                relationship.fieldNames = relationship.fieldNames || [
                    relationship.aliases[0] + "Rel",
                    relationship.aliases[1] + "Rel"
                ];
                relationship.reverseAliases = relationship.reverseAliases || [
                    pluralize(relationship.connects[1]),
                    pluralize(relationship.connects[0]),
                ];
            }
            else if (relationships_1.isChildOfRelationship(relationship)) {
                relationship.sourceCollection = name;
                relationship.targetCollection = relationships_1.getChildOfRelationshipTarget(relationship);
                relationship.single = !!relationship.singleChildOf;
                relationship.alias = relationship.alias || relationship.targetCollection;
                def.relationshipsByAlias[relationship.alias] = relationship;
                if (!relationship.reverseAlias) {
                    relationship.reverseAlias = relationship.single ? name : pluralize(name);
                }
                relationship.fieldName = relationship.fieldName || relationship.alias + "Rel";
            }
            else {
                throw new Error("Invalid relationship detected: " + JSON.stringify(relationship));
            }
        }
    };
    StorageRegistry.prototype._connectReverseRelationships = function () {
        var _this = this;
        Object.values(this.collections).forEach(function (sourceCollectionDef) {
            for (var _i = 0, _a = sourceCollectionDef.relationships; _i < _a.length; _i++) {
                var relationship = _a[_i];
                if (relationships_1.isConnectsRelationship(relationship)) {
                    var connected = [_this.collections[relationship.connects[0]], _this.collections[relationship.connects[1]]];
                    for (var idx = 0; idx < connected.length; ++idx) {
                        if (!connected[idx]) {
                            throw new Error("Collection '" + sourceCollectionDef.name + "' defined " +
                                "a 'connects' relation involving non-existing " +
                                ("collection '" + relationship.connects[idx]));
                        }
                    }
                    connected[0].reverseRelationshipsByAlias[relationship.reverseAliases[0]] = relationship;
                    connected[1].reverseRelationshipsByAlias[relationship.reverseAliases[1]] = relationship;
                }
                else if (relationships_1.isChildOfRelationship(relationship)) {
                    var targetCollectionDef = _this.collections[relationship.targetCollection];
                    if (!targetCollectionDef) {
                        var relationshipType = relationship.single ? 'singleChildOf' : 'childOf';
                        throw new Error("Collection '" + sourceCollectionDef.name + "' defined " +
                            ("a '" + relationshipType + "' relationship to non-existing ") +
                            ("collection '" + relationship.targetCollection));
                    }
                    targetCollectionDef.reverseRelationshipsByAlias[relationship.reverseAlias] = relationship;
                }
            }
        });
    };
    StorageRegistry.prototype._deprecationWarning = function (message) {
        console.warn("DEPRECATED: " + message);
    };
    return StorageRegistry;
}(events_1.EventEmitter));
exports.default = StorageRegistry;
//# sourceMappingURL=registry.js.map