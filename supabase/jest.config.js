// Separate from the extension's tests, which must not need a database
module.exports = {
    rootDir: '.',
    testMatch: ['<rootDir>/tests/**/*.test.ts'],
    testEnvironment: 'node',
    testTimeout: 30000,
    transform: {
        '^.+\\.ts$': ['ts-jest', { diagnostics: false }],
    },
}
