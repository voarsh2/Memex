import { AutoPk } from '../storage/types'

export type FieldsConfig<Params extends { [key: string]: any }> = {
    [K in keyof Params]: FieldConfig
}
export type FieldConfig = {
    type: 'string' | 'number' | 'boolean' | 'auto-pk'
    optional?: true
    enum?: string[]
}
export type FieldsResult<
    Params extends { [key: string]: any },
    Fields extends FieldsConfig<Params>
> = SuccessFieldsResult<Params, Fields>
export type ErrorFieldsResult<
    Params extends { [key: string]: any },
    Fields extends FieldsConfig<Params>
> = {
    errors: { [FieldName in keyof Fields]?: ErrorFieldResult }
} & {
    [FieldName in keyof Fields]: unknown
}
export type ErrorFieldResult =
    | MisssingErrorFieldResult
    | WrongTypeErrorFieldResult
    | InvalidEnumErrorFieldResult
    | InvalidFieldNameErrorFieldResult
export type MisssingErrorFieldResult = {
    error: 'missing'
    fieldName: string
}
export type InvalidFieldNameErrorFieldResult = {
    error: 'invalid-field-name'
    fieldName: string
    validFieldNames: string[]
}
export type WrongTypeErrorFieldResult = {
    error: 'wrong-type'
    fieldName: string
    expectedType: FieldConfig['type']
    actualValue: string
}
export type InvalidEnumErrorFieldResult = {
    error: 'invalid-enum'
    fieldName: string
    options: string[]
    actual: string
}

export type SuccessFieldsResult<
    Params extends { [key: string]: any },
    Fields extends FieldsConfig<Params>
> = {
    errors: null
} & {
    [FieldName in keyof Fields]: Fields[FieldName] extends true
        ? FieldResult<Fields[FieldName]> | undefined
        : FieldResult<Fields[FieldName]>
}
export type FieldResult<
    Field extends FieldConfig
> = Field['type'] extends 'string'
    ? string
    : Field['type'] extends 'number'
    ? number
    : Field['type'] extends 'boolean'
    ? boolean
    : Field['type'] extends 'auto-pk'
    ? AutoPk
    : never
export const santize = <Params, Fields extends FieldsConfig<Params>>(
    params: Params,
    config: Fields,
    options: { autoPkType: 'number' | 'string' },
): FieldsResult<Params, Fields> => {
    const errors: ErrorFieldsResult<Params, Fields>['errors'] = {}
    const fields: { [key: string]: any } = {}
    for (const [fieldName, rawFieldConfig] of Object.entries(config)) {
        const fieldConfig = rawFieldConfig as FieldConfig
        let value = params[fieldName]
        if (!value) {
            if (!fieldConfig.optional) {
                errors[fieldName as keyof Fields] = {
                    error: 'missing',
                    fieldName,
                }
            }
            continue
        }

        let typeError = false
        if (fieldConfig.type === 'boolean') {
            value = value.toString()
            typeError = value !== 'true' && value !== 'false'
            if (!typeError) {
                value = value === 'true'
            }
        } else if (fieldConfig.type === 'auto-pk') {
            typeError = typeof value !== options.autoPkType
        } else if (fieldConfig.type === 'number') {
            value = typeof value !== 'number' ? parseFloat(value) : value
            typeError = Number.isNaN(value)
        }
        if (typeError) {
            errors[fieldName as keyof Fields] = {
                error: 'wrong-type',
                fieldName,
                expectedType: fieldConfig.type,
                actualValue: value,
            }
            continue
        }

        if (fieldConfig.enum && !fieldConfig.enum.includes(value)) {
            errors[fieldName as keyof Fields] = {
                error: 'invalid-enum',
                fieldName,
                options: fieldConfig.enum,
                actual: value,
            }
            continue
        }
        fields[fieldName] = value
    }
    for (const fieldName of Object.keys(params)) {
        if (!config[fieldName]) {
            errors[fieldName as keyof Fields] = {
                error: 'invalid-field-name',
                fieldName,
                validFieldNames: Object.keys(config),
            }
        }
    }
    return {
        ...fields,
        errors: Object.keys(errors).length ? errors : null,
    } as any
}
