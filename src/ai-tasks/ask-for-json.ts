import type { ChatMessage } from '@worldbrain/memex-common/ts/summarization/index'

/** The user's model: one question, its whole reply */
export type AskModel = (messages: ChatMessage[]) => Promise<string>

/**
 * A question whose answer is read by code. `check` returns undefined for an
 * answer of the wrong shape, which is also how a failed request arrives
 */
export async function askForJson<T>(
    ask: AskModel,
    question: { instructions: string; content: string },
    check: (answer: unknown) => T | undefined,
): Promise<T> {
    const reply = await ask([
        { role: 'system', content: question.instructions },
        { role: 'user', content: question.content },
    ])
    const candidates: string[] = []
    const fenced = reply.match(/```(?:json)?\s*([\s\S]*?)```/i)?.[1]
    if (fenced) {
        candidates.push(fenced.trim())
    }
    let start = -1
    let depth = 0
    let quoted = false
    let escaped = false
    for (let i = 0; i < reply.length; i++) {
        const char = reply[i]
        if (quoted) {
            escaped = !escaped && char === '\\'
            if (!escaped && char === '"') quoted = false
            continue
        }
        if (char === '"') {
            quoted = true
        } else if (char === '{') {
            if (!depth) start = i
            depth++
        } else if (char === '}' && depth) {
            if (!--depth && start >= 0) {
                candidates.push(reply.slice(start, i + 1))
                start = -1
            }
        }
    }
    for (const candidate of candidates) {
        try {
            const answer = check(JSON.parse(candidate) as unknown)
            if (answer !== undefined) return answer
        } catch {
            // Try the next balanced candidate.
        }
    }
    throw new Error(`Unusable reply from the model: ${reply.slice(0, 200)}`)
}
