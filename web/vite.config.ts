import { existsSync, readdirSync, readFileSync, statSync } from 'fs'
import { extname, join, resolve } from 'path'
import { defineConfig, Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import commonjs from '@rollup/plugin-commonjs'
import { alias } from '../vite.aliases'

/** The PDF viewer the extension ships, served from the same files */
function pdfViewer(): Plugin {
    const root = resolve(__dirname, '../public')
    const folders = ['pdfjs', 'build']
    const types: { [extension: string]: string } = {
        '.html': 'text/html',
        '.js': 'text/javascript',
        '.css': 'text/css',
        '.svg': 'image/svg+xml',
        '.png': 'image/png',
    }
    const filesIn = (folder: string): string[] =>
        readdirSync(join(root, folder), { withFileTypes: true }).flatMap(
            (entry) => {
                const path = `${folder}/${entry.name}`
                return entry.isDirectory() ? filesIn(path) : [path]
            },
        )
    return {
        name: 'pdf-viewer',
        generateBundle() {
            for (const fileName of folders.flatMap(filesIn)) {
                const source = readFileSync(join(root, fileName))
                this.emitFile({ type: 'asset', fileName, source })
            }
        },
        configureServer(server) {
            server.middlewares.use((request, response, next) => {
                const path = request.url!.split('?')[0].slice(1)
                const file = join(root, path)
                if (
                    !folders.some((folder) => path.startsWith(`${folder}/`)) ||
                    path.includes('..') ||
                    !existsSync(file) ||
                    !statSync(file).isFile()
                ) {
                    return next()
                }
                const type = types[extname(file)] ?? 'application/octet-stream'
                response.setHeader('Content-Type', type)
                response.end(readFileSync(file))
            })
        },
    }
}

export default defineConfig(({ mode }) => ({
    root: __dirname,
    plugins: [
        react(),
        pdfViewer(),
        // These vendored packages are CommonJS, as in the extension's build
        commonjs({
            include: [
                /vendor[\\/]remove-stopwords[\\/]/,
                /vendor[\\/]worldbrain-memex-stemmer[\\/]/,
                /vendor[\\/]page-metadata-parser[\\/]/,
            ],
            transformMixedEsModules: true,
        }),
    ],
    resolve: {
        // Keys ending "$" mean that name exactly, which Vite writes as a pattern
        // Some vendored code reaches back into the extension's src/
        alias: Object.entries({
            ...alias,
            src: resolve(__dirname, '../src'),
        }).map(([name, replacement]) => ({
            find: name.endsWith('$')
                ? new RegExp(`^${name.slice(0, -1)}$`)
                : name,
            replacement,
        })),
        // One copy of each, shared with the vendored packages
        dedupe: ['react', 'react-dom', 'styled-components'],
    },
    define: {
        global: 'globalThis',
        'process.env.NODE_ENV': JSON.stringify(mode),
        // Only the in-browser storage works so far: see README.md
        'process.env.REACT_APP_BACKEND': JSON.stringify('memory'),
        'process.env': '{}',
    },
    preview: {
        port: 3000,
    },
    build: {
        outDir: resolve(__dirname, '../tmp/web'),
        emptyOutDir: true,
        // Icons are used as CSS masks, which inlined images break
        assetsInlineLimit: 0,
    },
}))
