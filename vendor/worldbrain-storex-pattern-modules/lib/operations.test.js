"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
var expect_1 = __importDefault(require("expect"));
var operations_1 = require("./operations");
describe('Predefined operations', function () {
    it('should be able to render operation args with objects', function () {
        var operation = { displayName: '$displayName:string' };
        var rendered = operations_1.renderOperationArgs(operation, { displayName: 'John Doe' });
        expect_1.default(rendered).toEqual({ displayName: 'John Doe' });
    });
    it('should be able to render operation args with arrays', function () {
        var operation = [{ displayName: '$displayName:string' }, { limit: '$limit:number', order: ['$order:string'] }];
        var rendered = operations_1.renderOperationArgs(operation, { limit: 10, order: 'displayName', displayName: 'John Doe' });
        expect_1.default(rendered).toEqual([{ displayName: 'John Doe' }, { limit: 10, order: ['displayName'] }]);
    });
});
//# sourceMappingURL=operations.test.js.map