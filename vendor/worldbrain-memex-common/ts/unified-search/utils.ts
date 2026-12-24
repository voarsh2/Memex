import { EVENT_PROVIDER_URLS } from '../constants'

export const isUrlAnEventPage = (url: string): boolean => {
    for (const providerUrl of EVENT_PROVIDER_URLS) {
        const re = new RegExp(providerUrl)
        if (re.test(url)) {
            return true
        }
    }
    return false
}
