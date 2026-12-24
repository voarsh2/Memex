"use strict";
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
var schema_1 = require("./schema");
var storex_1 = require("@worldbrain/storex");
function makeCleanerChain(cleaners) {
    var _this = this;
    return function (object, options) { return __awaiter(_this, void 0, void 0, function () {
        var cleaners_1, cleaners_1_1, cleaner, e_1_1;
        var e_1, _a;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    _b.trys.push([0, 5, 6, 7]);
                    cleaners_1 = __values(cleaners), cleaners_1_1 = cleaners_1.next();
                    _b.label = 1;
                case 1:
                    if (!!cleaners_1_1.done) return [3, 4];
                    cleaner = cleaners_1_1.value;
                    return [4, cleaner(object, options)];
                case 2:
                    object = (_b.sent()) || object;
                    _b.label = 3;
                case 3:
                    cleaners_1_1 = cleaners_1.next();
                    return [3, 1];
                case 4: return [3, 7];
                case 5:
                    e_1_1 = _b.sent();
                    e_1 = { error: e_1_1 };
                    return [3, 7];
                case 6:
                    try {
                        if (cleaners_1_1 && !cleaners_1_1.done && (_a = cleaners_1.return)) _a.call(cleaners_1);
                    }
                    finally { if (e_1) throw e_1.error; }
                    return [7];
                case 7: return [2, object];
            }
        });
    }); };
}
exports.makeCleanerChain = makeCleanerChain;
exports._cleanFullTextIndexFieldsForWrite = function (_a) {
    var purpose = _a.purpose;
    return function (object, options) { return __awaiter(void 0, void 0, void 0, function () {
        var _a, _b, _c, fieldName, fieldDef, fieldValue, stemmer, indexDef, fullTextField;
        var e_2, _d;
        return __generator(this, function (_e) {
            try {
                for (_a = __values(Object.entries(options.collectionDefinition.fields)), _b = _a.next(); !_b.done; _b = _a.next()) {
                    _c = __read(_b.value, 2), fieldName = _c[0], fieldDef = _c[1];
                    switch (fieldDef.type) {
                        case 'text':
                            if (fieldDef._index == null) {
                                continue;
                            }
                            fieldValue = object[fieldName];
                            if (!fieldValue) {
                                continue;
                            }
                            if (!options.stemmerSelector) {
                                throw new Error("You tried to write to an indexed text field (" + fieldName + ") without specifying a stemmer selector");
                            }
                            stemmer = options.stemmerSelector({
                                collectionName: options.collectionDefinition.name,
                                fieldName: fieldName,
                            });
                            if (!stemmer) {
                                throw new Error("You tried to write to an indexed text field (" + fieldName + ") without specifying a stemmer for that field");
                            }
                            indexDef = options.collectionDefinition.indices[fieldDef._index];
                            fullTextField = indexDef.fullTextIndexName || schema_1.getTermsIndex(fieldName);
                            if (purpose === 'update' &&
                                Object.keys(object).includes(fullTextField)) {
                                return [2];
                            }
                            object[fullTextField] = __spread(stemmer(fieldValue));
                            break;
                        default:
                    }
                }
            }
            catch (e_2_1) { e_2 = { error: e_2_1 }; }
            finally {
                try {
                    if (_b && !_b.done && (_d = _a.return)) _d.call(_a);
                }
                finally { if (e_2) throw e_2.error; }
            }
            return [2];
        });
    }); };
};
function _makeCustomFieldCleaner(options) {
    var _this = this;
    var purpose = options.purpose;
    var direction = purpose === 'read' ? 'from-storage' : 'to-storage';
    var method = direction === 'from-storage'
        ? 'prepareFromStorage'
        : 'prepareForStorage';
    return function (object, options) { return __awaiter(_this, void 0, void 0, function () {
        var _a, _b, _c, fieldName, fieldDef, oldValue, newValue, e_3_1;
        var e_3, _d;
        return __generator(this, function (_e) {
            switch (_e.label) {
                case 0:
                    _e.trys.push([0, 5, 6, 7]);
                    _a = __values(Object.entries(options.collectionDefinition.fields)), _b = _a.next();
                    _e.label = 1;
                case 1:
                    if (!!_b.done) return [3, 4];
                    _c = __read(_b.value, 2), fieldName = _c[0], fieldDef = _c[1];
                    if (!fieldDef.fieldObject) return [3, 3];
                    oldValue = object[fieldName];
                    if (purpose !== 'create' &&
                        !Object.keys(object).includes(fieldName)) {
                        return [3, 3];
                    }
                    return [4, fieldDef.fieldObject[method](oldValue)];
                case 2:
                    newValue = _e.sent();
                    object[fieldName] = newValue;
                    _e.label = 3;
                case 3:
                    _b = _a.next();
                    return [3, 1];
                case 4: return [3, 7];
                case 5:
                    e_3_1 = _e.sent();
                    e_3 = { error: e_3_1 };
                    return [3, 7];
                case 6:
                    try {
                        if (_b && !_b.done && (_d = _a.return)) _d.call(_a);
                    }
                    finally { if (e_3) throw e_3.error; }
                    return [7];
                case 7: return [2];
            }
        });
    }); };
}
exports._makeCustomFieldCleaner = _makeCustomFieldCleaner;
exports._cleanFieldAliasesForWrites = function (object, options) { return __awaiter(void 0, void 0, void 0, function () {
    var _a, _b, relationship;
    var e_4, _c;
    return __generator(this, function (_d) {
        try {
            for (_a = __values(options.collectionDefinition.relationships ||
                []), _b = _a.next(); !_b.done; _b = _a.next()) {
                relationship = _b.value;
                if (storex_1.isChildOfRelationship(relationship)) {
                    if (relationship.alias !== relationship.fieldName &&
                        typeof object[relationship.alias] !== 'undefined') {
                        object[relationship.fieldName] = object[relationship.alias];
                        delete object[relationship.alias];
                    }
                }
                else if (storex_1.isConnectsRelationship(relationship)) {
                    if (relationship.aliases[0] !== relationship.fieldNames[0] &&
                        typeof object[relationship.aliases[0]] !== 'undefined') {
                    }
                    if (relationship.aliases[1] !== relationship.fieldNames[1] &&
                        typeof object[relationship.aliases[1]] !== 'undefined') {
                    }
                }
            }
        }
        catch (e_4_1) { e_4 = { error: e_4_1 }; }
        finally {
            try {
                if (_b && !_b.done && (_c = _a.return)) _c.call(_a);
            }
            finally { if (e_4) throw e_4.error; }
        }
        return [2];
    });
}); };
exports._cleanFieldAliasesForReads = function (object, options) { return __awaiter(void 0, void 0, void 0, function () {
    var _a, _b, relationship;
    var e_5, _c;
    return __generator(this, function (_d) {
        try {
            for (_a = __values(options.collectionDefinition.relationships ||
                []), _b = _a.next(); !_b.done; _b = _a.next()) {
                relationship = _b.value;
                if (storex_1.isChildOfRelationship(relationship)) {
                    if (relationship.alias !== relationship.fieldName) {
                        object[relationship.alias] = object[relationship.fieldName];
                        delete object[relationship.fieldName];
                    }
                }
                else if (storex_1.isConnectsRelationship(relationship)) {
                    if (relationship.aliases[0] !== relationship.fieldNames[0] &&
                        typeof object[relationship.aliases[0]] !== 'undefined') {
                    }
                    if (relationship.aliases[1] !== relationship.fieldNames[1] &&
                        typeof object[relationship.aliases[1]] !== 'undefined') {
                    }
                }
            }
        }
        catch (e_5_1) { e_5 = { error: e_5_1 }; }
        finally {
            try {
                if (_b && !_b.done && (_c = _a.return)) _c.call(_a);
            }
            finally { if (e_5) throw e_5.error; }
        }
        return [2];
    });
}); };
//# sourceMappingURL=object-cleaning.js.map