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
var user_logic_1 = require("user-logic");
var user_logic_2 = require("./user-logic");
var isPlainObject = require('lodash/isPlainObject');
function renderOperationArgs(operation, vars, options) {
    var e_1, _a;
    if (isPlainObject(operation)) {
        var obj = {};
        try {
            for (var _b = __values(Object.entries(operation)), _c = _b.next(); !_c.done; _c = _b.next()) {
                var _d = __read(_c.value, 2), k = _d[0], v = _d[1];
                var value = renderOperationArgs(v, vars, options);
                if (!(options === null || options === void 0 ? void 0 : options.removeUndefinedValues) || typeof value !== 'undefined') {
                    obj[k] = value;
                }
            }
        }
        catch (e_1_1) { e_1 = { error: e_1_1 }; }
        finally {
            try {
                if (_c && !_c.done && (_a = _b.return)) _a.call(_b);
            }
            finally { if (e_1) throw e_1.error; }
        }
        return obj;
    }
    else if (operation instanceof Array) {
        return operation.map(function (elem) { return renderOperationArgs(elem, vars, options); });
    }
    else if (typeof operation === 'string') {
        var logic = new user_logic_1.UserLogic({ definition: operation, operations: { valueTemplate: user_logic_2.typedValueTemplate } });
        return logic.evaluate(vars);
    }
    else {
        return operation;
    }
}
exports.renderOperationArgs = renderOperationArgs;
//# sourceMappingURL=operations.js.map