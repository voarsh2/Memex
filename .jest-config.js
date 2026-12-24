module.exports = {
    testMatch: ['<rootDir>/src/**/*.test.(js|jsx|ts|tsx)'],
    rootDir: '.',
    // Some dependencies ship untranspiled TS (ui-logic, user-logic) or
    // ESM only (uuid, firebase), so they have to go through ts-jest too.
    transform: {
        '^.+\\.[tj]sx?$': '<rootDir>/scripts/jest-transform.js',
    },
    testEnvironment: 'node',
    transformIgnorePatterns: [
        // ESM-only or TS-only packages, at any depth in node_modules
        '/node_modules/(?!(.*/)?(firebase|@firebase|uuid|ui-logic-core|ui-logic-react|user-logic|serialize-error|non-error-serializer|jose|parse5|js-combinatorics|queue|marked|entities)/)',
    ],
    modulePaths: ['<rootDir>'],
    moduleNameMapper: {
        '\\.(css|less)$': 'identity-obj-proxy',
        // Keep these in step with the aliases in vite.config.ts, so tests run
        // the same vendored sources which ship in the extension.
        '^@worldbrain/memex-common$':
            '<rootDir>/vendor/worldbrain-memex-common/ts',
        '^@worldbrain/memex-common/(.*)$':
            '<rootDir>/vendor/worldbrain-memex-common/$1',
        '^@worldbrain/memex-stemmer$':
            '<rootDir>/vendor/worldbrain-memex-stemmer/ts/index.ts',
        '^@worldbrain/memex-stemmer/(.*)$':
            '<rootDir>/vendor/worldbrain-memex-stemmer/$1',
        '^@worldbrain/storex$':
            '<rootDir>/vendor/worldbrain-storex/ts/index.ts',
        '^@worldbrain/storex/(?:ts|lib)(/.*)?$':
            '<rootDir>/vendor/worldbrain-storex/ts$1',
        '^@worldbrain/storex/(.*)$':
            '<rootDir>/vendor/worldbrain-storex/ts/$1',
        '^@worldbrain/storex-backend-dexie$':
            '<rootDir>/vendor/worldbrain-storex-backend-dexie/ts/index.ts',
        '^@worldbrain/storex-backend-dexie/(?:ts|lib)(/.*)?$':
            '<rootDir>/vendor/worldbrain-storex-backend-dexie/ts$1',
        '^@worldbrain/storex-backend-dexie/(.*)$':
            '<rootDir>/vendor/worldbrain-storex-backend-dexie/ts/$1',
        '^@worldbrain/storex-pattern-modules$':
            '<rootDir>/vendor/worldbrain-storex-pattern-modules/ts/index.ts',
        '^@worldbrain/storex-pattern-modules/(?:ts|lib)(/.*)?$':
            '<rootDir>/vendor/worldbrain-storex-pattern-modules/ts$1',
        '^@worldbrain/storex-pattern-modules/(.*)$':
            '<rootDir>/vendor/worldbrain-storex-pattern-modules/ts/$1',
        '^@worldbrain/storex-sync$':
            '<rootDir>/vendor/worldbrain-storex-sync/ts/index.ts',
        '^@worldbrain/storex-sync/(?:ts|lib)(/.*)?$':
            '<rootDir>/vendor/worldbrain-storex-sync/ts$1',
        '^@worldbrain/storex-sync/(.*)$':
            '<rootDir>/vendor/worldbrain-storex-sync/ts/$1',
        '^@worldbrain/storex-middleware-change-watcher$':
            '<rootDir>/vendor/worldbrain-storex-middleware-change-watcher/ts/index.ts',
        '^@worldbrain/storex-middleware-change-watcher/(?:ts|lib)(/.*)?$':
            '<rootDir>/vendor/worldbrain-storex-middleware-change-watcher/ts$1',
        '^@worldbrain/storex-middleware-change-watcher/(.*)$':
            '<rootDir>/vendor/worldbrain-storex-middleware-change-watcher/ts/$1',
        'linkedom/worker': 'linkedom',
    },
    moduleFileExtensions: ['js', 'jsx', 'ts', 'tsx'],
    setupFiles: ['jest-webextension-mock', './setupJest.js'],
    resolver: '<rootDir>/jest.resolver.js',
    unmockedModulePathPatterns: [
        '<rootDir>/node_modules/react',
        '<rootDir>/node_modules/react-dom',
        '<rootDir>/node_modules/react-addons-test-utils',
        '<rootDir>/node_modules/fbjs',
    ],
    // Enable this to get type-checking back (maybe when we get CI set up again)
    // maxWorkers: 1,
}
