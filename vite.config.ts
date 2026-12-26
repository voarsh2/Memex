import { resolve } from 'path'
import fs from 'fs'
import { defineConfig, build, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { crx } from '@crxjs/vite-plugin'
import commonjs from '@rollup/plugin-commonjs'
import type { ManifestV3Export } from '@crxjs/vite-plugin'
import tsconfigPaths from 'vite-tsconfig-paths'
import packageJson from './package.json'

// Chrome refuses to load an extension script containing Unicode noncharacters
// such as U+FFFF ("It isn't UTF-8 encoded"), which minifiers write out raw
/** Set to build elsewhere than the folder a browser may have loaded */
const OUT_DIR = process.env.EXT_OUT_DIR ?? 'extension'

const esbuild = { charset: 'ascii' as const }

export default defineConfig(async ({ command, mode: viteMode }) => {
    const envDir = resolve(__dirname, 'private')
    const env = loadEnv(viteMode, envDir)

    // Main entry points
    if (process.env.MANIFEST_VERSION === '2') {
        throw new Error(
            'Manifest V2 is retired; the supported extension target is Manifest V3.',
        )
    }

    const inputEntries = {
        background: './src/background-mv3.ts',
        popup: './src/popup/index.tsx',
        options: './src/options/options.tsx',
        snapshot: './snapshot.html',
    }

    const contentScripts = [
        {
            name: 'content_script',
            entry: './src/content-scripts/content_script/global_webpage.ts',
        },
        {
            name: 'content_script_pdfjs',
            entry: './src/content-scripts/content_script/global_pdfjs.ts',
        },
        {
            name: 'content_script_in_page_ui_injections',
            entry: './src/content-scripts/content_script/in-page-ui-injections.ts',
        },
        {
            name: 'content_script_ribbon',
            entry: './src/content-scripts/content_script/ribbon.ts',
        },
        {
            name: 'content_script_tooltip',
            entry: './src/content-scripts/content_script/tooltip.ts',
        },
        {
            name: 'content_script_sidebar',
            entry: './src/content-scripts/content_script/sidebar.ts',
        },
    ]

    const manifestModule = await import('./src/manifest-v3.json', {
        with: { type: 'json' },
    })
    const manifest: ManifestV3Export = manifestModule.default
    // Keep the installed extension version aligned with the package we built.
    // The old manifests carried an unrelated 0.3.3 value.
    manifest.version = packageJson.version

    const manifestForCrx = JSON.parse(JSON.stringify(manifest))
    delete manifestForCrx.content_scripts

    const alias = {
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

    const define = {
        global: 'globalThis',
        // Defined for backward compatibility with external code and old usages
        'process.env.FIREBASE_MEMEX_API_KEY': JSON.stringify(
            env.VITE_FIREBASE_MEMEX_API_KEY,
        ),
        'process.env.FIREBASE_MEMEX_AUTH_DOMAIN': JSON.stringify(
            env.VITE_FIREBASE_MEMEX_AUTH_DOMAIN,
        ),
        'process.env.FIREBASE_MEMEX_DATABSE_URL': JSON.stringify(
            env.VITE_FIREBASE_MEMEX_DATABSE_URL,
        ),
        'process.env.FIREBASE_MEMEX_PROJECT_ID': JSON.stringify(
            env.VITE_FIREBASE_MEMEX_PROJECT_ID,
        ),
        'process.env.REACT_APP_FIREBASE_PROJECT_ID': JSON.stringify(
            env.VITE_FIREBASE_MEMEX_PROJECT_ID,
        ),
        'process.env.NODE_ENV': JSON.stringify(viteMode),
        'process.env.FIREBASE_MEMEX_MESSAGING_SENDER_ID': JSON.stringify(
            env.VITE_FIREBASE_MEMEX_MESSAGING_SENDER_ID,
        ),
        'process.env.FIREBASE_MEMEX_APP_ID': JSON.stringify(
            env.VITE_FIREBASE_MEMEX_APP_ID,
        ),
        'process.env.FIREBASE_MEMEX_MEASUREMENT_ID': JSON.stringify(
            env.VITE_FIREBASE_MEMEX_MEASUREMENT_ID,
        ),
        'process.env.FIREBASE_MEMEX_STORAGE_BUCKET': JSON.stringify(
            env.VITE_FIREBASE_MEMEX_STORAGE_BUCKET,
        ),
        'process.env.COUNTLY_APP_KEY': JSON.stringify(env.VITE_COUNTLY_APP_KEY),
        'process.env.COUNTLY_SERVER_URL': JSON.stringify(
            env.VITE_COUNTLY_SERVER_URL,
        ),
        'process.env.DEV_ANALYTICS': JSON.stringify(env.VITE_DEV_ANALYTICS),
        'process.env.FCM_VAPID_KEY': JSON.stringify(env.VITE_FCM_VAPID_KEY),
        'process.env.SENTRY_DSN': JSON.stringify(
            env.VITE_SENTRY_DSN ??
                'https://205014a0f65e4160a29db2935250b47c@sentry.io/305612',
        ),

        // VITE_ prefixed keys for new code usage (sourced from VITE-prefixed env vars in .env)
        'import.meta.env.VITE_FIREBASE_MEMEX_API_KEY': JSON.stringify(
            env.VITE_FIREBASE_MEMEX_API_KEY,
        ),
        'import.meta.env.VITE_FIREBASE_MEMEX_AUTH_DOMAIN': JSON.stringify(
            env.VITE_FIREBASE_MEMEX_AUTH_DOMAIN,
        ),
        'import.meta.env.VITE_FIREBASE_MEMEX_DATABSE_URL': JSON.stringify(
            env.VITE_FIREBASE_MEMEX_DATABSE_URL,
        ),
        'import.meta.env.VITE_FIREBASE_MEMEX_PROJECT_ID': JSON.stringify(
            env.VITE_FIREBASE_MEMEX_PROJECT_ID,
        ),
        'import.meta.env.VITE_FIREBASE_MEMEX_MESSAGING_SENDER_ID':
            JSON.stringify(env.VITE_FIREBASE_MEMEX_MESSAGING_SENDER_ID),
        'import.meta.env.VITE_FIREBASE_MEMEX_APP_ID': JSON.stringify(
            env.VITE_FIREBASE_MEMEX_APP_ID,
        ),
        'import.meta.env.VITE_FIREBASE_MEMEX_MEASUREMENT_ID': JSON.stringify(
            env.VITE_FIREBASE_MEMEX_MEASUREMENT_ID,
        ),
        'import.meta.env.VITE_FIREBASE_MEMEX_STORAGE_BUCKET': JSON.stringify(
            env.VITE_FIREBASE_MEMEX_STORAGE_BUCKET,
        ),
        'import.meta.env.VITE_COUNTLY_APP_KEY': JSON.stringify(
            env.VITE_COUNTLY_APP_KEY,
        ),
        'import.meta.env.VITE_COUNTLY_SERVER_URL': JSON.stringify(
            env.VITE_COUNTLY_SERVER_URL,
        ),
        'import.meta.env.VITE_DEV_ANALYTICS': JSON.stringify(
            env.VITE_DEV_ANALYTICS,
        ),
        'import.meta.env.VITE_FCM_VAPID_KEY': JSON.stringify(
            env.VITE_FCM_VAPID_KEY,
        ),
    }

    const buildContentScriptsPlugin = () => ({
        name: 'build-content-scripts',
        async closeBundle() {
            console.log('Building content scripts in parallel...')
            // Re-load env vars to ensure they are fresh for the content scripts build
            const env = loadEnv(viteMode, envDir)
            const contentScriptsDefine = {
                ...define,
                // Re-define these to ensure they catch the re-loaded env values
                'process.env.FIREBASE_MEMEX_API_KEY': JSON.stringify(
                    env.VITE_FIREBASE_MEMEX_API_KEY,
                ),
                'process.env.FIREBASE_MEMEX_AUTH_DOMAIN': JSON.stringify(
                    env.VITE_FIREBASE_MEMEX_AUTH_DOMAIN,
                ),
                'process.env.FIREBASE_MEMEX_DATABSE_URL': JSON.stringify(
                    env.VITE_FIREBASE_MEMEX_DATABSE_URL,
                ),
                'process.env.FIREBASE_MEMEX_PROJECT_ID': JSON.stringify(
                    env.VITE_FIREBASE_MEMEX_PROJECT_ID,
                ),
                'process.env.REACT_APP_FIREBASE_PROJECT_ID': JSON.stringify(
                    env.VITE_FIREBASE_MEMEX_PROJECT_ID,
                ),
                'process.env.FIREBASE_MEMEX_MESSAGING_SENDER_ID':
                    JSON.stringify(env.VITE_FIREBASE_MEMEX_MESSAGING_SENDER_ID),
                'process.env.FIREBASE_MEMEX_APP_ID': JSON.stringify(
                    env.VITE_FIREBASE_MEMEX_APP_ID,
                ),
                'process.env.FIREBASE_MEMEX_MEASUREMENT_ID': JSON.stringify(
                    env.VITE_FIREBASE_MEMEX_MEASUREMENT_ID,
                ),
                'process.env.FIREBASE_MEMEX_STORAGE_BUCKET': JSON.stringify(
                    env.VITE_FIREBASE_MEMEX_STORAGE_BUCKET,
                ),
                'import.meta.env.VITE_FIREBASE_MEMEX_API_KEY': JSON.stringify(
                    env.VITE_FIREBASE_MEMEX_API_KEY,
                ),
                'import.meta.env.VITE_FIREBASE_MEMEX_AUTH_DOMAIN':
                    JSON.stringify(env.VITE_FIREBASE_MEMEX_AUTH_DOMAIN),
                'import.meta.env.VITE_FIREBASE_MEMEX_DATABSE_URL':
                    JSON.stringify(env.VITE_FIREBASE_MEMEX_DATABSE_URL),
                'import.meta.env.VITE_FIREBASE_MEMEX_PROJECT_ID':
                    JSON.stringify(env.VITE_FIREBASE_MEMEX_PROJECT_ID),
                'import.meta.env.VITE_FIREBASE_MEMEX_MESSAGING_SENDER_ID':
                    JSON.stringify(env.VITE_FIREBASE_MEMEX_MESSAGING_SENDER_ID),
                'import.meta.env.VITE_FIREBASE_MEMEX_APP_ID': JSON.stringify(
                    env.VITE_FIREBASE_MEMEX_APP_ID,
                ),
                'import.meta.env.VITE_FIREBASE_MEMEX_MEASUREMENT_ID':
                    JSON.stringify(env.VITE_FIREBASE_MEMEX_MEASUREMENT_ID),
                'import.meta.env.VITE_FIREBASE_MEMEX_STORAGE_BUCKET':
                    JSON.stringify(env.VITE_FIREBASE_MEMEX_STORAGE_BUCKET),
            }

            await Promise.all(
                contentScripts.map((script) => {
                    console.log(`Building ${script.name}...`)
                    return build({
                        configFile: false,
                        mode: viteMode,
                        define: contentScriptsDefine,
                        plugins: [
                            tsconfigPaths(),
                            react({ babel: { plugins: [] } }),
                            commonjs({
                                include: [
                                    /vendor[\\/]remove-stopwords[\\/]/,
                                    /vendor[\\/]worldbrain-memex-stemmer[\\/]/,
                                ],
                                transformMixedEsModules: true,
                            }),
                        ],
                        resolve: { alias },
                        esbuild,
                        build: {
                            emptyOutDir: false,
                            outDir: OUT_DIR,
                            lib: {
                                entry: script.entry,
                                name: script.name,
                                formats: ['iife'], // IIFE to fix syntax error
                                fileName: () => `${script.name}.js`,
                            },
                            rollupOptions: {
                                output: {
                                    extend: true,
                                    // One stylesheet per script, for
                                    // injecting into its shadow root
                                    assetFileNames: (asset) =>
                                        asset.name?.endsWith('.css')
                                            ? `${script.name}.css`
                                            : 'assets/[name].[hash].[ext]',
                                },
                            },
                        },
                    })
                }),
            )
            console.log('Content scripts built.')

            const outManifestPath = resolve(
                __dirname,
                `${OUT_DIR}/manifest.json`,
            )
            if (fs.existsSync(outManifestPath)) {
                const outManifest = JSON.parse(
                    fs.readFileSync(outManifestPath, 'utf-8'),
                )
                const originalManifest = manifest as any
                if (originalManifest.content_scripts) {
                    const pathMap = {
                        './src/content-scripts/content_script/global_webpage.ts':
                            'content_script.js',
                        './src/content-scripts/content_script/global_pdfjs.ts':
                            'content_script_pdfjs.js',
                        './src/content-scripts/content_script/in-page-ui-injections.ts':
                            'content_script_in_page_ui_injections.js',
                        './src/content-scripts/content_script/ribbon.ts':
                            'content_script_ribbon.js',
                        './src/content-scripts/content_script/tooltip.ts':
                            'content_script_tooltip.js',
                        './src/content-scripts/content_script/sidebar.ts':
                            'content_script_sidebar.js',
                    }
                    outManifest.content_scripts =
                        originalManifest.content_scripts.map((cs: any) => {
                            const newJs = cs.js?.map(
                                (jsFile: string) => pathMap[jsFile] || jsFile,
                            )
                            return { ...cs, js: newJs }
                        })
                    fs.writeFileSync(
                        outManifestPath,
                        JSON.stringify(outManifest, null, 4),
                    )
                    console.log('Manifest patched with content scripts.')
                }
            }
        },
    })

    return {
        envDir: resolve(__dirname, 'private'),
        plugins: [
            tsconfigPaths(),
            react({ babel: { plugins: [] } }),
            commonjs({
                include: [
                    /vendor[\\/]remove-stopwords[\\/]/,
                    /vendor[\\/]worldbrain-memex-stemmer[\\/]/,
                    /vendor[\\/]page-metadata-parser[\\/]/,
                ],
                transformMixedEsModules: true,
            }),
            crx({ manifest: manifestForCrx }),
            buildContentScriptsPlugin(),
        ],
        resolve: { alias },
        esbuild,
        define,
        optimizeDeps: {
            include: [
                'firebase/app',
                'firebase/auth',
                'dexie',
                'dexie-mongoify',
                'page-metadata-parser',
                '@josephg/resolvable',
                'styled-components',
            ],
            exclude: ['pdfjs-dist'],
        },
        build: {
            target: 'es2022',
            sourcemap: true,
            cssCodeSplit: true,
            outDir: OUT_DIR,
            emptyOutDir: true,
            rollupOptions: {
                input: inputEntries,
                output: {
                    entryFileNames: '[name].js',
                    chunkFileNames: 'assets/chunk-[hash].js',
                    assetFileNames: 'assets/[name].[hash].[ext]',
                },
                manualChunks: undefined,
            },
        },
        publicDir: 'public',
        server: {
            port: 3000,
            strictPort: true,
            hmr: { port: 24678 },
        },
    }
})

