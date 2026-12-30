// The endpoint which turns text into vectors, in the OpenAI format, as Ollama
// and most AI gateways serve it.
//
//   EMBEDDING_URL    e.g. http://ollama:11434/v1
//   EMBEDDING_MODEL
//   EMBEDDING_KEY    optional

declare const Deno: any

/** Null where none is set up */
export function embeddingModel(): string | null {
    return Deno.env.get('EMBEDDING_URL')
        ? Deno.env.get('EMBEDDING_MODEL') || null
        : null
}

export async function embed(
    texts: string[],
    timeout: number,
): Promise<number[][]> {
    const key = Deno.env.get('EMBEDDING_KEY')
    const base = Deno.env.get('EMBEDDING_URL').replace(/\/+$/, '')
    const response = await fetch(`${base}/embeddings`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            ...(key ? { Authorization: `Bearer ${key}` } : {}),
        },
        body: JSON.stringify({ model: embeddingModel(), input: texts }),
        signal: AbortSignal.timeout(timeout),
    })
    if (!response.ok) {
        throw new Error(
            `Embeddings: ${response.status} ${await response.text()}`,
        )
    }
    const { data } = await response.json()
    return data.map(({ embedding }) => embedding)
}
