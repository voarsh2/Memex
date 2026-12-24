"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
var expect_1 = __importDefault(require("expect"));
var user_logic_1 = require("user-logic");
var user_logic_2 = require("./user-logic");
describe('Custom user logic', function () {
    it('should parse typed strings', function () {
        var logic = new user_logic_1.UserLogic({ definition: '$foo:string', operations: { valueTemplate: user_logic_2.typedValueTemplate } });
        expect_1.default(logic.evaluate({ foo: 'bla' })).toEqual('bla');
    });
});
//# sourceMappingURL=user-logic.test.js.map