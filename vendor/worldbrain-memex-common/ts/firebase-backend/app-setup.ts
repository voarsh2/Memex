import firebaseModule from 'firebase-admin'

export function getFirebase(): typeof firebaseModule {
    if (!process.env.FIREBASE_SA_PRIVATE_KEY) {
        throw new Error('Could not find FB Admin SDK service account key')
    }

    if (!firebaseModule.apps.length) {
        const privateKeyBuffer = Buffer.from(
            process.env.FIREBASE_SA_PRIVATE_KEY,
            'base64',
        )
        firebaseModule.initializeApp({
            projectId: process.env.FIREBASE_MEMEX_PROJECT_ID,
            databaseURL: process.env.FIREBASE_MEMEX_DATABSE_URL,
            storageBucket: process.env.FIREBASE_MEMEX_STORAGE_BUCKET,
            credential: firebaseModule.credential.cert({
                privateKey: privateKeyBuffer.toString('utf-8'),
                clientEmail: process.env.FIREBASE_SA_EMAIL,
                projectId: process.env.FIREBASE_MEMEX_PROJECT_ID,
            }),
        })
    }

    return firebaseModule
}
