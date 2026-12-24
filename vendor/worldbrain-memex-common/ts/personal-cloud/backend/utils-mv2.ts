import { getAuth } from 'firebase/auth'
import type firebaseModule from 'firebase/compat'
import type { SyncTriggerSetup, UploadToMediaParams } from './types'

export const initFirestoreSyncTriggerListener = (
    firebase: typeof firebaseModule,
): SyncTriggerSetup => (lastProcessedTime, getDeviceId, onChanges) => {
    const currentUser = getAuth().currentUser
    if (!currentUser) {
        return null
    }

    const unsubscribe = firebase
        .firestore()
        .collection('personalDataChange')
        .doc(currentUser.uid)
        .collection('objects')
        .where(
            'createdWhen',
            '>',
            firebase.firestore.Timestamp.fromMillis(lastProcessedTime),
        )
        .onSnapshot(async (snapshot) => {
            if (!snapshot) {
                return
            }
            const deviceId = await getDeviceId()
            const changes = snapshot
                .docChanges()
                .filter(
                    (change) =>
                        change.type === 'added' &&
                        change.doc.data()['createdByDevice'] !== deviceId,
                )
            if (!changes.length) {
                return
            }
            onChanges(changes.length)
        })

    return { unsubscribe }
}
