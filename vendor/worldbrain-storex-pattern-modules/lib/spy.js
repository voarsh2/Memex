"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
function installModuleSpy(mod) {
    var _loop_1 = function (property) {
        if (property !== 'operation' && property.substr(0, 1) !== '_') {
            var orig_1 = mod[property];
            if (typeof orig_1 !== 'function') {
                return "continue";
            }
            mod[property] = function () {
                var args = [];
                for (var _i = 0; _i < arguments.length; _i++) {
                    args[_i] = arguments[_i];
                }
                var proxy = new Proxy(mod, {
                    get: function (target, name) {
                        if (name !== 'operation') {
                            return target[name];
                        }
                        return function (operation, context) {
                            return target['operation'](operation, context, property);
                        };
                    }
                });
                return orig_1.apply(proxy, args);
            };
        }
    };
    for (var property in mod) {
        _loop_1(property);
    }
}
exports.installModuleSpy = installModuleSpy;
//# sourceMappingURL=spy.js.map