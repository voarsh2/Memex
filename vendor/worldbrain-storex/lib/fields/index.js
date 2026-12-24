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
var random_key_1 = require("./random-key");
var types_1 = require("./types");
var UrlField = (function (_super) {
    __extends(UrlField, _super);
    function UrlField() {
        var _this = _super !== null && _super.apply(this, arguments) || this;
        _this.primitiveType = 'string';
        return _this;
    }
    return UrlField;
}(types_1.Field));
exports.UrlField = UrlField;
var MediaField = (function (_super) {
    __extends(MediaField, _super);
    function MediaField() {
        var _this = _super !== null && _super.apply(this, arguments) || this;
        _this.primitiveType = 'binary';
        return _this;
    }
    return MediaField;
}(types_1.Field));
exports.MediaField = MediaField;
var FieldTypeRegistry = (function () {
    function FieldTypeRegistry() {
        this.fieldTypes = {};
    }
    FieldTypeRegistry.prototype.registerType = function (name, type) {
        this.fieldTypes[name] = type;
        return this;
    };
    FieldTypeRegistry.prototype.registerTypes = function (fieldTypes) {
        Object.assign(this.fieldTypes, fieldTypes);
        return this;
    };
    return FieldTypeRegistry;
}());
exports.FieldTypeRegistry = FieldTypeRegistry;
function createDefaultFieldTypeRegistry() {
    var registry = new FieldTypeRegistry();
    return registry.registerTypes({
        'random-key': random_key_1.RandomKeyField,
        'url': UrlField,
    });
}
exports.createDefaultFieldTypeRegistry = createDefaultFieldTypeRegistry;
//# sourceMappingURL=index.js.map