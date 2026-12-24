import fs from 'fs'
import path from 'path'
import ts from 'typescript'

// styled-components 6 parses CSS strictly: one stray brace silently drops the
// rules around it (this is what once emptied the in-page ribbon)
describe('styled-components style blocks', () => {
    const walk = (dir: string): string[] =>
        fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
            const file = path.join(dir, entry.name)
            return entry.isDirectory() ? walk(file) : [file]
        })

    it('have balanced braces', () => {
        const unbalanced: string[] = []
        const files = ['src', 'vendor/worldbrain-memex-common/ts']
            .flatMap(walk)
            .filter((file) => /\.(tsx?|jsx?)$/.test(file))

        for (const file of files) {
            const source = ts.createSourceFile(
                file,
                fs.readFileSync(file, 'utf8'),
                ts.ScriptTarget.Latest,
                true,
            )
            const visit = (node: ts.Node) => {
                if (
                    ts.isTaggedTemplateExpression(node) &&
                    /^(styled|css|keyframes|createGlobalStyle)\b/.test(
                        node.tag.getText(source),
                    )
                ) {
                    const { template } = node
                    const css = (
                        ts.isNoSubstitutionTemplateLiteral(template)
                            ? template.text
                            : template.head.text +
                              template.templateSpans
                                  .map((span) => 'X' + span.literal.text)
                                  .join('')
                    )
                        .replace(/\/\*[\s\S]*?\*\//g, '')
                        .replace(/(^|\s)\/\/[^\n]*/g, '$1')
                        .replace(/'[^'\n]*'|"[^"\n]*"/g, '""')
                    let depth = 0
                    let lowest = 0
                    for (const char of css) {
                        depth += char === '{' ? 1 : char === '}' ? -1 : 0
                        lowest = Math.min(lowest, depth)
                    }
                    if (depth !== 0 || lowest < 0) {
                        unbalanced.push(`${file} at ${node.getStart(source)}`)
                    }
                }
                ts.forEachChild(node, visit)
            }
            visit(source)
        }

        expect(unbalanced).toEqual([])
    })
})
