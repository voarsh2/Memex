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
Object.defineProperty(exports, "__esModule", { value: true });
var StorexError = (function (_super) {
    __extends(StorexError, _super);
    function StorexError(msg) {
        var _newTarget = this.constructor;
        var _this = _super.call(this, msg) || this;
        Object.setPrototypeOf(_this, _newTarget.prototype);
        return _this;
    }
    return StorexError;
}(Error));
exports.StorexError = StorexError;
var DeletionTooBroadError = (function (_super) {
    __extends(DeletionTooBroadError, _super);
    function DeletionTooBroadError(collection, query, limit, actual) {
        var _this = _super.call(this, "You wanted to delete only " + limit + " objects from the " + collection + " collection, but you almost deleted " + actual + "!" +
            "Phew, that was close, you owe me a beer! Oh, and you can find the query you tried to execute as the .query property of this error.") || this;
        _this.collection = collection;
        _this.query = query;
        _this.limit = limit;
        _this.actual = actual;
        _this.deletionTooBroad = true;
        return _this;
    }
    return DeletionTooBroadError;
}(StorexError));
exports.DeletionTooBroadError = DeletionTooBroadError;
var UnimplementedError = (function (_super) {
    __extends(UnimplementedError, _super);
    function UnimplementedError() {
        return _super !== null && _super.apply(this, arguments) || this;
    }
    return UnimplementedError;
}(StorexError));
exports.UnimplementedError = UnimplementedError;
var InvalidOptionsError = (function (_super) {
    __extends(InvalidOptionsError, _super);
    function InvalidOptionsError() {
        return _super !== null && _super.apply(this, arguments) || this;
    }
    return InvalidOptionsError;
}(StorexError));
exports.InvalidOptionsError = InvalidOptionsError;
//# sourceMappingURL=errors.js.map