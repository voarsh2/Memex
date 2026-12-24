export interface AccessRules {
    ownership?: OwnershipRules;
    permissions?: PermissionRules;
    validation?: ValidationRules;
    constraints?: ConstraintRules;
}
export declare type AccessType = 'list' | 'read' | 'create' | 'update' | 'delete';
export declare type OwnershipRules = {
    [collection: string]: OwnershipRule;
};
export interface OwnershipRule {
    field: string;
    access: 'full' | AccessType[];
}
export declare type PermissionRules = {
    [collection: string]: PermissionAccessTypeRules;
};
export declare type PermissionAccessTypeRules = {
    [Type in AccessType]?: PermissionRule;
};
export interface PermissionRule {
    group?: string;
    prepare?: RulePreparation[];
    rule: RuleLogic;
}
export declare type ValidationRules = {
    [collection: string]: ValidationRule[];
};
export interface ValidationRule {
    field: string;
    rule: RuleLogic;
}
export declare type ConstraintRules = ConstraintRule[];
export interface ConstraintRule {
    prepare?: RulePreparation[];
    rule: RuleLogic;
}
export declare type RulePreparation = FindObjectPermissionPreparation | CountObjectsPermissionPreparation;
export interface BasePermissionPreparation {
    placeholder: string;
}
export interface FindObjectPermissionPreparation extends BasePermissionPreparation {
    operation: 'findObject';
    collection: string;
    where: {
        [key: string]: any;
    };
}
export interface CountObjectsPermissionPreparation extends BasePermissionPreparation {
    operation: 'countObjects';
    collection: string;
    where: {
        [key: string]: any;
    };
}
export declare type RuleLogic = RuleLogicValue | RuleLogicBinaryOp | RuleLogicExists | RuleLogicNot;
export interface RuleLogicArray extends Array<RuleLogic> {
}
export declare type RuleLogicValue = string | number | boolean | null;
export declare type RuleLogicBinaryOpKey = 'or' | 'and' | 'eq' | 'ne' | 'gt' | 'ge' | 'lt' | 'le' | 'has';
export declare type RuleLogicBinaryOp = {
    [OpKey in RuleLogicBinaryOpKey]?: RuleLogicArray;
};
export declare type RuleLogicExists = {
    exists: string;
};
export declare type RuleLogicNot = {
    not: RuleLogic;
};
