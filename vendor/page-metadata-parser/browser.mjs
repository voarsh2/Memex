const makeUrlAbsolute = (base, relative) => new URL(relative, base).href
const parseUrl = (url) => new URL(url).host

function getProvider(host) {
  return host
    .replace(/www[a-zA-Z0-9]*\./, '')
    .replace('.co.', '.')
    .split('.')
    .slice(0, -1)
    .join(' ')
}

function buildRuleSet(ruleSet) {
  return (doc, context) => {
    let maxScore = 0
    let maxValue

    for (let currRule = 0; currRule < ruleSet.rules.length; currRule++) {
      const [query, handler] = ruleSet.rules[currRule]
      const elements = Array.from(doc.querySelectorAll(query))

      if (elements.length) {
        for (const element of elements) {
          let score = ruleSet.rules.length - currRule

          if (ruleSet.scorers) {
            for (const scorer of ruleSet.scorers) {
              const newScore = scorer(element, score)
              if (newScore) score = newScore
            }
          }

          if (score > maxScore) {
            maxScore = score
            maxValue = handler(element)
          }
        }
      }
    }

    if (!maxValue && ruleSet.defaultValue) maxValue = ruleSet.defaultValue(context)

    if (maxValue) {
      if (ruleSet.processors) {
        for (const processor of ruleSet.processors) {
          maxValue = processor(maxValue, context)
        }
      }
      if (maxValue.trim) maxValue = maxValue.trim()
      return maxValue
    }
  }
}

export const metadataRuleSets = {
  description: {
    rules: [
      ['meta[property="og:description"]', (element) => element.getAttribute('content')],
      ['meta[name="description" i]', (element) => element.getAttribute('content')],
    ],
  },
  icon: {
    rules: [
      ['link[rel="apple-touch-icon"]', (element) => element.getAttribute('href')],
      ['link[rel="apple-touch-icon-precomposed"]', (element) => element.getAttribute('href')],
      ['link[rel="icon" i]', (element) => element.getAttribute('href')],
      ['link[rel="fluid-icon"]', (element) => element.getAttribute('href')],
      ['link[rel="shortcut icon"]', (element) => element.getAttribute('href')],
      ['link[rel="Shortcut Icon"]', (element) => element.getAttribute('href')],
      ['link[rel="mask-icon"]', (element) => element.getAttribute('href')],
    ],
    scorers: [
      (element, score) => {
        const sizes = element.getAttribute('sizes')
        if (sizes) {
          const sizeMatches = sizes.match(/\d+/g)
          if (sizeMatches) return sizeMatches[0]
        }
      },
    ],
    defaultValue: () => 'favicon.ico',
    processors: [(iconUrl, context) => makeUrlAbsolute(context.url, iconUrl)],
  },
  image: {
    rules: [
      ['meta[property="og:image:secure_url"]', (element) => element.getAttribute('content')],
      ['meta[property="og:image:url"]', (element) => element.getAttribute('content')],
      ['meta[property="og:image"]', (element) => element.getAttribute('content')],
      ['meta[name="twitter:image"]', (element) => element.getAttribute('content')],
      ['meta[property="twitter:image"]', (element) => element.getAttribute('content')],
      ['meta[name="thumbnail"]', (element) => element.getAttribute('content')],
    ],
    processors: [(imageUrl, context) => makeUrlAbsolute(context.url, imageUrl)],
  },
  keywords: {
    rules: [['meta[name="keywords" i]', (element) => element.getAttribute('content')]],
    processors: [(keywords) => keywords.split(',').map((keyword) => keyword.trim())],
  },
  title: {
    rules: [
      ['meta[property="og:title"]', (element) => element.getAttribute('content')],
      ['meta[name="twitter:title"]', (element) => element.getAttribute('content')],
      ['meta[property="twitter:title"]', (element) => element.getAttribute('content')],
      ['meta[name="hdl"]', (element) => element.getAttribute('content')],
      ['title', (element) => element.text],
    ],
  },
  language: {
    rules: [
      ['html[lang]', (element) => element.getAttribute('lang')],
      ['meta[name="language" i]', (element) => element.getAttribute('content')],
    ],
    processors: [(language) => language.split('-')[0]],
  },
  type: { rules: [['meta[property="og:type"]', (element) => element.getAttribute('content')]] },
  url: {
    rules: [
      ['a.amp-canurl', (element) => element.getAttribute('href')],
      ['link[rel="canonical"]', (element) => element.getAttribute('href')],
      ['meta[property="og:url"]', (element) => element.getAttribute('content')],
    ],
    defaultValue: (context) => context.url,
    processors: [(url, context) => makeUrlAbsolute(context.url, url)],
  },
  provider: {
    rules: [['meta[property="og:site_name"]', (element) => element.getAttribute('content')]],
    defaultValue: (context) => getProvider(parseUrl(context.url)),
  },
}

export function getMetadata(doc, url, customRuleSets) {
  const metadata = {}
  const context = { url }
  const ruleSets = customRuleSets || metadataRuleSets
  for (const ruleSetKey of Object.keys(ruleSets)) {
    metadata[ruleSetKey] = buildRuleSet(ruleSets[ruleSetKey])(doc, context)
  }
  return metadata
}

export { buildRuleSet, getProvider }
