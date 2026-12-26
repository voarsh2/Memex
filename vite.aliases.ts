import { resolve } from 'path'

/** Where the vendored packages are, for the extension and the web app alike */
export const alias = {
    '@': resolve(__dirname, './src'),
    '@worldbrain/storex$': resolve(
        __dirname,
        './vendor/worldbrain-storex/ts/index.ts',
    ),
    '@worldbrain/storex/ts': resolve(
        __dirname,
        './vendor/worldbrain-storex/ts',
    ),
    '@worldbrain/storex/lib': resolve(
        __dirname,
        './vendor/worldbrain-storex/ts',
    ),
    '@worldbrain/storex-backend-dexie$': resolve(
        __dirname,
        './vendor/worldbrain-storex-backend-dexie/ts/index.ts',
    ),
    '@worldbrain/storex-backend-dexie/ts': resolve(
        __dirname,
        './vendor/worldbrain-storex-backend-dexie/ts',
    ),
    '@worldbrain/storex-backend-dexie/lib': resolve(
        __dirname,
        './vendor/worldbrain-storex-backend-dexie/ts',
    ),
    '@worldbrain/storex-pattern-modules/ts': resolve(
        __dirname,
        './vendor/worldbrain-storex-pattern-modules/ts',
    ),
    '@worldbrain/storex-pattern-modules$': resolve(
        __dirname,
        './vendor/worldbrain-storex-pattern-modules/ts/index.ts',
    ),
    '@worldbrain/storex-pattern-modules/lib': resolve(
        __dirname,
        './vendor/worldbrain-storex-pattern-modules/ts',
    ),
    '@worldbrain/storex-middleware-change-watcher$': resolve(
        __dirname,
        './vendor/worldbrain-storex-middleware-change-watcher/ts/index.ts',
    ),
    '@worldbrain/storex-middleware-change-watcher/ts': resolve(
        __dirname,
        './vendor/worldbrain-storex-middleware-change-watcher/ts',
    ),
    '@worldbrain/storex-middleware-change-watcher/lib': resolve(
        __dirname,
        './vendor/worldbrain-storex-middleware-change-watcher/ts',
    ),
    '@worldbrain/memex-common': resolve(
        __dirname,
        './vendor/worldbrain-memex-common',
    ),
    '@worldbrain/memex-stemmer': resolve(
        __dirname,
        './vendor/worldbrain-memex-stemmer',
    ),
    '@worldbrain/storex-sync$': resolve(
        __dirname,
        './vendor/worldbrain-storex-sync/ts/index.ts',
    ),
    '@worldbrain/storex-sync/ts': resolve(
        __dirname,
        './vendor/worldbrain-storex-sync/ts',
    ),
    '@worldbrain/storex-sync/lib': resolve(
        __dirname,
        './vendor/worldbrain-storex-sync/ts',
    ),
    'remove-stopwords': resolve(
        __dirname,
        './vendor/remove-stopwords',
    ),
    'page-metadata-parser': resolve(
        __dirname,
        './vendor/page-metadata-parser',
    ),
    'user-logic': resolve(__dirname, './node_modules/user-logic'),
    'ui-logic-core': resolve(
        __dirname,
        './node_modules/ui-logic-core',
    ),
    'ui-logic-react': resolve(
        __dirname,
        './node_modules/ui-logic-react',
    ),
}
