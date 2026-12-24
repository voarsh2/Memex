const makeUrlAbsolute = (base, relative) => new URL(relative, base).href
const parseUrl = (url) => new URL(url).host

export { makeUrlAbsolute, parseUrl }
