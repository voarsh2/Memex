import { StemmerSelector } from '@worldbrain/storex-backend-dexie'
import textStemmer from '@worldbrain/memex-stemmer/ts'

import urlStemmer from './url-stemmer'

// List names are matched as typed, so unlike page text they keep stop words
// and punctuation. The recovered stemmer package lacks this export.
export const listNameStemmer = (text: string): Set<string> =>
    new Set(text.toLowerCase().split(/[\s/]+/).filter(Boolean))

const selector: StemmerSelector = (args) => {
    switch (args.collectionName) {
        case 'pages':
            return pages(args)
        case 'annotations':
            return annotations(args)
        case 'customLists':
        default:
            return customLists(args)
    }
}

const pages: StemmerSelector = (args) => {
    switch (args.fieldName) {
        case 'fullUrl':
            return urlStemmer
        case 'fullTitle':
        case 'text':
        default:
            return textStemmer
    }
}

const annotations: StemmerSelector = (args) => {
    switch (args.fieldName) {
        case 'pageTitle':
        case 'comment':
        case 'body':
        default:
            return textStemmer
    }
}

const customLists: StemmerSelector = (args) => {
    switch (args.fieldName) {
        case 'searchableName':
        default:
            return listNameStemmer
    }
}

export default selector
