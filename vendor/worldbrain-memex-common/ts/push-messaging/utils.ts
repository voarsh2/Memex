import type { SharedListReference } from '../content-sharing/types'

export const getSharedListTopic = ({ id }: SharedListReference): string =>
    `sharedListFCMTopic-${id}`
