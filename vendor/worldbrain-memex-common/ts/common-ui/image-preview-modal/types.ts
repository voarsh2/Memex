import { UIEvent, UISignal } from '../../main-ui/classes/logic'

export interface ImagePreviewModalDependencies {
    getRootElement: () => HTMLElement
    closeModal: () => void
    imageSource: string
}

export interface ImagePreviewModalState {}

export type ImagePreviewModalEvent = UIEvent<{
    saveNewTemplate: { template: string }
}>

export type ImagePreviewModalSignal = UISignal<{ type: 'nothing-yet' }>
