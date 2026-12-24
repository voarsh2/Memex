"use strict";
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
Object.defineProperty(exports, "__esModule", { value: true });
function _processFieldUpdates(updates, object) {
    var e_1, _a;
    var updateOpAppliers = {
        $inc: function (obj, key, value) { return (obj[key] += value); },
        $set: function (obj, key, value) { return (obj[key] = value); },
        $mul: function (obj, key, value) { return (obj[key] *= value); },
        $unset: function (obj, key) { return (obj[key] = undefined); },
        $rename: function () { return undefined; },
        $min: function () { return undefined; },
        $max: function () { return undefined; },
        $addToSet: function () { return undefined; },
        $pop: function () { return undefined; },
        $push: function () { return undefined; },
        $pull: function () { return undefined; },
        $pullAll: function () { return undefined; },
        $slice: function () { return undefined; },
        $sort: function () { return undefined; },
    };
    var _loop_1 = function (updateKey, updateVal) {
        if (updateOpAppliers[updateKey] != null) {
            Object.entries(updateVal).forEach(function (_a) {
                var _b = __read(_a, 2), key = _b[0], val = _b[1];
                return updateOpAppliers[updateKey](object, key, val);
            });
        }
        else {
            object[updateKey] = updateVal;
        }
    };
    try {
        for (var _b = __values(Object.entries(updates)), _c = _b.next(); !_c.done; _c = _b.next()) {
            var _d = __read(_c.value, 2), updateKey = _d[0], updateVal = _d[1];
            _loop_1(updateKey, updateVal);
        }
    }
    catch (e_1_1) { e_1 = { error: e_1_1 }; }
    finally {
        try {
            if (_c && !_c.done && (_a = _b.return)) _a.call(_b);
        }
        finally { if (e_1) throw e_1.error; }
    }
}
exports._processFieldUpdates = _processFieldUpdates;
//# sourceMappingURL=update-ops.js.map