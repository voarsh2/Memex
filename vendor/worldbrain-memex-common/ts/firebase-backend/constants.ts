export const runningInEmulator = process.env.FUNCTIONS_EMULATOR
export const runningAsFunction = !!process.env.FIREBASE_CONFIG

export const testUserDetails = {
    uid: 'CGPoLZClUlh1pIejEFwKjv3lCl32',
    token: { email: 'test@example.com' },
}
