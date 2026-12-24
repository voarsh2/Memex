const absoluteUrl = (base, relative) => new URL(relative, base).href

module.exports = {
  makeUrlAbsolute(base, relative) {
    return absoluteUrl(base, relative)
  },
  parseUrl(url) {
    return new URL(url).host
  },
}
