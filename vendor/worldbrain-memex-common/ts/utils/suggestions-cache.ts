export async function updateSuggestionsCache(args: {
    added?: number
    removed?: number
    suggestionLimit?: number
    getCache(): Promise<number[]>
    setCache(suggestions: number[]): Promise<void>
}) {
    let suggestions = await args.getCache()

    if (args.added != null) {
        const index = suggestions.indexOf(args.added)
        if (index !== -1) {
            delete suggestions[index]
            suggestions = suggestions.filter((s) => s != null)
        }
        suggestions.unshift(args.added)
    }

    if (args.removed != null) {
        const index = suggestions.indexOf(args.removed)
        delete suggestions[index]
        suggestions = suggestions.filter((s) => s != null)
    }

    if (args.suggestionLimit) {
        suggestions = suggestions.slice(0, args.suggestionLimit)
    }

    await args.setCache(suggestions)
}
