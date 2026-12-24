"use strict";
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
Object.defineProperty(exports, "__esModule", { value: true });
var utils_1 = require("@worldbrain/storex/lib/utils");
function _flattenBatch(originalBatch, registry) {
    var e_1, _a;
    var generatedBatch = [];
    var placeholdersGenerated = 0;
    var generatePlaceholder = function () { return "auto-gen:" + ++placeholdersGenerated; };
    var _loop_1 = function (step) {
        var e_2, _a;
        if (step.operation !== 'createObject') {
            generatedBatch.push(step);
            return "continue";
        }
        var dissection = utils_1.dissectCreateObjectOperation(step, registry, {
            generatePlaceholder: (function () {
                var isFirst = true;
                return function () {
                    if (isFirst) {
                        isFirst = false;
                        return step.placeholder || generatePlaceholder();
                    }
                    else {
                        return generatePlaceholder();
                    }
                };
            })(),
        });
        var creationBatch = utils_1.convertCreateObjectDissectionToBatch(dissection);
        try {
            for (var creationBatch_1 = (e_2 = void 0, __values(creationBatch)), creationBatch_1_1 = creationBatch_1.next(); !creationBatch_1_1.done; creationBatch_1_1 = creationBatch_1.next()) {
                var object = creationBatch_1_1.value;
                generatedBatch.push(object);
            }
        }
        catch (e_2_1) { e_2 = { error: e_2_1 }; }
        finally {
            try {
                if (creationBatch_1_1 && !creationBatch_1_1.done && (_a = creationBatch_1.return)) _a.call(creationBatch_1);
            }
            finally { if (e_2) throw e_2.error; }
        }
    };
    try {
        for (var originalBatch_1 = __values(originalBatch), originalBatch_1_1 = originalBatch_1.next(); !originalBatch_1_1.done; originalBatch_1_1 = originalBatch_1.next()) {
            var step = originalBatch_1_1.value;
            _loop_1(step);
        }
    }
    catch (e_1_1) { e_1 = { error: e_1_1 }; }
    finally {
        try {
            if (originalBatch_1_1 && !originalBatch_1_1.done && (_a = originalBatch_1.return)) _a.call(originalBatch_1);
        }
        finally { if (e_1) throw e_1.error; }
    }
    return generatedBatch;
}
exports._flattenBatch = _flattenBatch;
function normalizeOptionalFields(object, collectionDefinition) {
    var e_3, _a;
    try {
        for (var _b = __values(Object.entries(collectionDefinition.fields)), _c = _b.next(); !_c.done; _c = _b.next()) {
            var _d = __read(_c.value, 2), fieldName = _d[0], fieldDefinition = _d[1];
            if (fieldDefinition.optional &&
                typeof object[fieldName] === 'undefined') {
                object[fieldName] = null;
            }
        }
    }
    catch (e_3_1) { e_3 = { error: e_3_1 }; }
    finally {
        try {
            if (_c && !_c.done && (_a = _b.return)) _a.call(_b);
        }
        finally { if (e_3) throw e_3.error; }
    }
}
exports.normalizeOptionalFields = normalizeOptionalFields;
//# sourceMappingURL=utils.js.map