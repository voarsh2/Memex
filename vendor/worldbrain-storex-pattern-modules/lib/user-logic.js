"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
var operations_1 = require("user-logic/lib/operations");
function typedValueTemplate(args) {
    args.definition = args.definition.split(':')[0];
    return operations_1.valueTemplateNode(args);
}
exports.typedValueTemplate = typedValueTemplate;
//# sourceMappingURL=user-logic.js.map