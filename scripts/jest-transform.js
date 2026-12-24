// ts-jest emits CommonJS, where Vite's `import.meta.env` is a syntax error.
const tsJest = require('ts-jest').default.createTransformer({
    tsconfig: 'tsconfig.jest.json',
    isolatedModules: true,
})

const rewrite = (source) =>
    source.replace(/\bimport\.meta\.env\b/g, 'process.env')

module.exports = {
    process: (source, path, options) =>
        tsJest.process(rewrite(source), path, options),
    getCacheKey: (source, path, options) =>
        tsJest.getCacheKey(rewrite(source), path, options),
}
