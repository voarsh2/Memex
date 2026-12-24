import { UIEvent, UISignal } from '../main-ui/classes/logic'

export interface PromptTemplatesDependencies {}

export interface PromptTemplatesState {}

export type PromptTemplatesEvent = UIEvent<{
    saveNewTemplate: { template: string }
}>

export type PromptTemplatesSignal = UISignal<{ type: 'nothing-yet' }>
