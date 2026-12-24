async function run() {
    const USER_ID = 'CHANGE_ME_TO_A_USER_ID' // Change this before running
    const PAGE_SIZE = 500
    let totalDeleteCount = 0
    let offset = 0

    while (true) {
        let snapshot = await db
            .collection(`personalDataChange/${USER_ID}/objects`)
            .where('type', '==', 'delete')
            .offset(offset)
            .limit(PAGE_SIZE)
            .get()

        if (snapshot.empty) {
            console.log(`Finished - total delete count: ${totalDeleteCount}`)
            break
        }

        console.log(
            `PAGE #${offset / PAGE_SIZE + 1} - processing ${
                snapshot.size
            } delete sync entries`,
        )

        // For each matching deleted entry, delete all associated sync log entries (concurrently)
        let deletionPromises = []
        for (let doc of snapshot.docs) {
            let data = doc.data()
            if (data.objectId == null) {
                continue
            }

            let promise = processDeletion(data.objectId)
            deletionPromises.push(promise)
        }
        await Promise.all(deletionPromises)
        offset += PAGE_SIZE
    }

    async function processDeletion(objectId) {
        let toDelete = await db
            .collection(`personalDataChange/${USER_ID}/objects`)
            .where('objectId', '==', objectId)
            .get()

        console.log(
            `obj ID: ${objectId} - # entries to delete: ${toDelete.size}`,
        )

        if (toDelete.empty) {
            console.log(`obj ID: ${objectId} - Nothing to delete`)
            return
        }

        totalDeleteCount += toDelete.size

        let batch = db.batch()
        toDelete.forEach((doc) => batch.delete(doc.ref))
        await batch.commit()
    }
}
