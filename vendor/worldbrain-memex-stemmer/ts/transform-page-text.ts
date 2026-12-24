const urlRegex = (options: { exact?: boolean; strict?: boolean } = {}) => {
    const protocol = `(?:(?:[a-z]+:)?//)${options.strict === false ? '?' : ''}`
    const auth = '(?:\\S+(?::\\S*)?@)?'
    const host = '(?:(?:[a-z\\u00a1-\\uffff0-9][-_]*)*[a-z\\u00a1-\\uffff0-9]+)'
    const domain = '(?:\\.(?:[a-z\\u00a1-\\uffff0-9]-*)*[a-z\\u00a1-\\uffff0-9]+)*'
    const tld = '(?:\\.[a-z\\u00a1-\\uffff]{2,})\\.?'
    const port = '(?::\\d{2,5})?'
    const path = '(?:[/?#][^\\s"]*)?'
    const source = `(?:${protocol}|www\\.)${auth}(?:localhost|${host}${domain}${tld})${port}${path}`
    return new RegExp(options.exact ? `(?:^${source}$)` : source, 'i')
}
import sw from 'remove-stopwords'
import rmDiacritics from './remove-diacritics'

import { DEFAULT_TERM_SEPARATOR } from './constants'

const termSeparator = new RegExp(DEFAULT_TERM_SEPARATOR.source, 'gu')
const allWhitespacesPattern = /\s+/g
const nonWordsPattern = /[\u2000-\u206F\u2E00-\u2E7F\\!"#$%&()*+,./:;<=>?[\]^_`{|}~«»。（）ㅇ©ºø°]/gi
const apostrophePattern = /['’]/g
const wantedDashPattern = /(\S+)-(\S+)/g
const unwantedDashPattern = /\s+-\s+/g
const longWords = /\b\w{30,}\b/gi
const randomDigits = /\b(\d{1,3}|\d{5,})\b/gi
const urlPattern = urlRegex()

// Pictures pasted into notes are held as data URLs, which aren't words
const dataUrlPattern = /data:[\w/+.-]+;base64,[a-z0-9+/=]+/gi

const removeUrls = (text = '') =>
    text.replace(dataUrlPattern, ' ').replace(urlPattern, ' ')

const removePunctuation = (text = '') => text.replace(nonWordsPattern, ' ')

const cleanupWhitespaces = (text = '') =>
    text.replace(allWhitespacesPattern, ' ').trim()

/**
 * Split string into strings of words, then remove duplicates (using `Set` constructor).
 *
 * @param {string} [text=''] Input string
 * @param {string|RegExp} [wordDelim=' '] Delimiter to split `input` into words.
 * @returns {string} Version of `text` param without duplicate words.
 */
export const removeDupeWords = (text = '') =>
    [...new Set(text.split(termSeparator))].join(' ')

const removeUselessWords = (text = '', lang) => {
    const oldString = text.split(termSeparator)
    const newString = sw.removeStopwords(oldString, lang)
    return newString.join(' ')
}

const combinePunctuation = (text = '') => text.replace(apostrophePattern, '')

// Extract individual words from any words-connected-by-dashes
const splitDashes = (text = '') => {
    const matches = text.match(wantedDashPattern)

    if (matches == null) {
        return text.replace(unwantedDashPattern, ' ')
    }

    // Split up dash-words, deriving new words to add to the text
    const newWords = matches
        .map(match => match.split('-'))
        .reduce((a, b) => [...a, ...b])
        .join(' ')

    // Ensure to remove any other dash/hyphens in the text that don't connect words (have spaces around)
    return `${text} ${newWords}`.replace(unwantedDashPattern, ' ')
}

const removeDiacritics = (text = '') => {
    return rmDiacritics(text)
}

const removeRandomDigits = (text = '') => text.replace(randomDigits, ' ')

const removeLongWords = (text = '') => text.replace(longWords, ' ')

/**
 * Takes in some text content and strips it of unneeded data. Currently does
 * puncation (although includes accented characters), numbers, and whitespace.
 * TODO: pass in options to disable certain functionality.
 *
 * @param {any} content A content string to transform.
 * @returns {any} Object containing the transformed `content` + less important
 *  `lengthBefore`, `lengthAfter` stats.
 */
export default function transform(
    text = '',
    { lang = 'en' }: { lang?: string } = {},
) {
    // Short circuit if no text
    if (!text.trim().length) {
        return { text, lenAfter: 0, lenBefore: 0 }
    }

    // Difference between browser and Node.js, so use .call() to supress type error
    let searchableText = text.toLocaleLowerCase.call(text, lang)

    // Remove URLs first before we start messing with things
    searchableText = removeUrls(searchableText)

    // CJK text has no spaces between words, so each character is indexed on its
    // own, which is also how search queries are split
    searchableText = processCJKCharacters(searchableText)

    // Removes ' from words effectively combining them
    // Example O'Grady => OGrady
    searchableText = combinePunctuation(searchableText)

    // Splits words with - into separate words
    // Example "chevron-right": "chevron right chevron-right"
    searchableText = splitDashes(searchableText)

    // Changes accented characters to regular letters
    searchableText = removeDiacritics(searchableText)

    searchableText = removePunctuation(searchableText)

    searchableText = removeDupeWords(searchableText)

    // Removes all single digits and digits over 5+ characters
    searchableText = removeRandomDigits(searchableText)

    // Removes 'stopwords' such as they'll, don't, however ect..
    searchableText = removeUselessWords(searchableText, lang)

    // We don't care about non-single-space whitespace (' ' is cool)
    searchableText = cleanupWhitespaces(searchableText)

    // Removes all words 20+ characters long
    searchableText = removeLongWords(searchableText)

    return {
        text: searchableText,
        lenBefore: text.length,
        lenAfter: searchableText.length,
    }
}

export const transformPageText = transform
export const processCJKCharacters = (text = '') => text.replace(/([\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff])/gu, ' $1 ')
