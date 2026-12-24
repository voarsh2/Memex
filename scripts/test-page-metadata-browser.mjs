import assert from 'node:assert/strict'
import fs from 'node:fs'
import Module from 'node:module'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { JSDOM } from 'jsdom'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const parserPath = path.join(
    root,
    'vendor',
    'page-metadata-parser',
    'browser.mjs',
)
const urlUtilsPath = path.join(
    root,
    'vendor',
    'page-metadata-parser',
    'url-utils.mjs',
)

const urlUtilsSource = fs.readFileSync(urlUtilsPath, 'utf8')
assert.doesNotMatch(
    urlUtilsSource,
    /\b(?:require|import)\s*\(\s*['"](?:node:)?url['"]\s*\)/,
    'browser URL utility must not import Node url',
)

const originalLoad = Module._load
Module._load = function (request, ...args) {
    if (request === 'url' || request === 'node:url') {
        throw new Error(`Node URL module was imported: ${request}`)
    }
    return originalLoad.call(this, request, ...args)
}

try {
    const { getMetadata } = await import(pathToFileURL(parserPath).href)
    const dom = new JSDOM(`
        <!doctype html>
        <html>
            <head>
                <title>Browser URL boundary</title>
                <link rel="canonical" href="/canonical">
                <link rel="icon" href="/favicon.ico">
            </head>
            <body></body>
        </html>
    `)
    const metadata = getMetadata(
        dom.window.document,
        'https://example.test/article',
    )

    assert.equal(metadata.url, 'https://example.test/canonical')
    assert.equal(metadata.icon, 'https://example.test/favicon.ico')
    assert.equal(metadata.provider, 'example')
} finally {
    Module._load = originalLoad
}

const bundle = fs.readFileSync(path.join(root, 'extension', 'background.js'), 'utf8')
assert.doesNotMatch(
    bundle,
    /page-metadata-parser\/url-utils\.js[\s\S]{0,5000}\brequire\s*\(\s*['"](?:node:)?url['"]\s*\)/,
    'MV3 background bundle must not retain the Node URL branch',
)

const sourceMapPath = path.join(root, 'extension', 'background.js.map')
if (fs.existsSync(sourceMapPath)) {
    const sourceMap = JSON.parse(fs.readFileSync(sourceMapPath, 'utf8'))
    const parserSources = sourceMap.sources.filter((source) =>
        source.includes('page-metadata-parser'),
    )
    assert.ok(
        parserSources.some((source) =>
            source.includes('vendor/page-metadata-parser'),
        ),
        `expected the generated bundle to resolve page-metadata-parser from vendor; got ${parserSources.join(', ')}`,
    )
    assert.ok(
        !parserSources.some((source) =>
            source.includes('node_modules/page-metadata-parser'),
        ),
        `generated bundle still resolves page-metadata-parser from node_modules: ${parserSources.join(', ')}`,
    )
}

console.log('page-metadata-parser browser boundary passed')
