import { Reqs } from 'common/types'

interface PCGamingWikiPageDetails {
  description: string
  genres: string[]
  developers: string[]
  wikipedia: string
  gogId: string
  steamId: string
  reqs: Reqs[]
}

function normalizeTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

function compactTitle(title: string): string {
  return normalizeTitle(title).replace(/ /g, '')
}

export function titlesMatch(left: string, right: string): boolean {
  const a = normalizeTitle(left)
  const b = normalizeTitle(right)
  if (!a || !b) return false
  return a === b || compactTitle(left) === compactTitle(right)
}

export function titleContainsLibraryPhrase(
  pageTitle: string,
  libraryTitle: string
): boolean {
  const page = withoutLeadingThe(normalizeTitle(pageTitle))
  const library = withoutLeadingThe(normalizeTitle(libraryTitle))
  if (!page || !library) return false
  return (
    page === library ||
    page.startsWith(`${library} `) ||
    page.endsWith(` ${library}`) ||
    page.includes(` ${library} `)
  )
}

const editionSuffix =
  /\s+(game of the year(?: edition)?|goty(?: edition)?|complete edition|deluxe edition|gold edition|collector s edition|ultimate edition|premium edition)$/

export function stripEditionSuffix(title: string): string {
  const stripped = title
    .replace(
      /\s*[:\-–]?\s+(game of the year(?: edition)?|goty(?: edition)?|complete edition|deluxe edition|gold edition|collector'?s edition|ultimate edition|premium edition)\s*$/i,
      ''
    )
    .trim()
  return stripped || title
}

function withoutLeadingThe(title: string): string {
  return title.startsWith('the ') ? title.slice(4) : title
}

export function titlesCompatibleForLookup(
  pageTitle: string,
  libraryTitle: string
): boolean {
  if (titlesMatch(pageTitle, libraryTitle)) return true

  const page = withoutLeadingThe(normalizeTitle(pageTitle))
  const library = withoutLeadingThe(normalizeTitle(libraryTitle))
  if (!page || !library) return false
  if (page === library) return true

  const libraryBase = library.replace(editionSuffix, '').trim()
  return Boolean(libraryBase) && libraryBase !== library && libraryBase === page
}

const sequelToken =
  /^(ii|iii|iv|vi{0,3}|ix|xi{0,3}|xiv|xv|xvi{0,3}|xix|xx|\d+|part|episode|chapter|season)$/

export function titlesUniquePrefixMatch(
  pageTitle: string,
  libraryTitle: string
): boolean {
  if (titlesCompatibleForLookup(pageTitle, libraryTitle)) return true

  const page = withoutLeadingThe(normalizeTitle(pageTitle))
  const library = withoutLeadingThe(normalizeTitle(libraryTitle))
  if (!page || !library || page === library) return false
  if (!page.startsWith(`${library} `)) return false

  const rest = page.slice(library.length).trim()
  if (!rest) return false
  const first = rest.split(' ')[0]
  if (sequelToken.test(first)) return false
  if (/^\d{4}$/.test(first)) return false
  return Boolean(rest)
}

export function storeTitleCompatible(
  storeName: string,
  libraryTitle: string
): boolean {
  if (titlesCompatibleForLookup(storeName, libraryTitle)) return true

  const store = withoutLeadingThe(normalizeTitle(storeName))
  const library = withoutLeadingThe(normalizeTitle(libraryTitle))
  if (!store || !library || !store.startsWith(`${library} `)) return false

  const rest = store.slice(library.length).trim()
  const first = rest.split(' ')[0]
  if (/^(ii|iii|iv|vi{0,3}|ix|xi{0,2}|xiv|xv|\d+)$/.test(first)) {
    return false
  }
  return editionSuffix.test(` ${rest}`)
}

export function stripMarkup(text: string): string {
  let cleaned = text
  cleaned = cleaned.replace(/<ref\b[^>]*>[\s\S]*?<\/ref>/gi, ' ')
  cleaned = cleaned.replace(/<ref\b[^/]*\/>/gi, ' ')
  cleaned = stripTemplates(cleaned)
  cleaned = cleaned.replace(/\[\[(?:[^|\]]*\|)?([^\]]+)\]\]/g, '$1')
  cleaned = cleaned.replace(/\[(?:https?:\/\/[^\s\]]+)\s+([^\]]+)\]/g, '$1')
  cleaned = cleaned.replace(/'{2,}/g, '')
  cleaned = cleaned.replace(/<br\s*\/?>/gi, '\n')
  cleaned = cleaned.replace(
    /<\/?(?:p|div|h[1-6]|li|tr|blockquote|section|article|ul|ol)(?:\s[^>]*)?>/gi,
    '\n'
  )
  cleaned = cleaned.replace(/<[^>]+>/g, ' ')
  cleaned = decodeHtmlEntities(cleaned)
  cleaned = cleaned.replace(/[ \t]+\n/g, '\n')
  cleaned = cleaned.replace(/\n{3,}/g, '\n\n')
  cleaned = cleaned.replace(/[ \t]{2,}/g, ' ')
  return cleaned.trim()
}

export function parsePCGamingWikiPageDetails(
  wikitext: string
): PCGamingWikiPageDetails {
  return {
    description: parseIntroduction(wikitext),
    genres: parseGenres(wikitext),
    developers: parseDevelopers(wikitext),
    wikipedia: firstMatch(wikitext, /\|\s*wikipedia\s*=\s*([^\n|]+)/i),
    gogId: firstMatch(wikitext, /\|\s*gogcom id\s*=\s*([0-9]+)/i),
    steamId: firstMatch(wikitext, /\|\s*steam appid\s*=\s*([0-9]+)/i),
    reqs: parseSystemRequirements(wikitext)
  }
}

function firstMatch(text: string, regex: RegExp): string {
  return text.match(regex)?.[1]?.trim() ?? ''
}

function parseIntroduction(wikitext: string): string {
  const intro = extractTemplateField(wikitext, 'Introduction', 'introduction')
  return stripMarkup(intro)
}

function parseGenres(wikitext: string): string[] {
  const template = extractNamedTemplates(
    wikitext,
    'Infobox game/row/taxonomy/genres'
  )[0]
  if (!template) return []
  const inner = template.replace(/^\{\{/, '').replace(/\}\}$/, '')
  const pipe = inner.indexOf('|')
  const raw = pipe >= 0 ? inner.slice(pipe + 1).trim() : ''
  return splitList(stripMarkup(raw))
}

function parseDevelopers(wikitext: string): string[] {
  const developers: string[] = []
  const regex = /\{\{Infobox game\/row\/developer\|([^}|]+)/gi
  for (const match of wikitext.matchAll(regex)) {
    const name = match[1]?.trim()
    if (name) developers.push(name)
  }
  return developers
}

function parseSystemRequirements(wikitext: string): Reqs[] {
  const blocks = extractNamedTemplates(wikitext, 'System requirements')
  if (!blocks.length) return []

  const parsed = blocks.map(parseTemplateFields)
  const hasSpecs = (fields: Record<string, string>) =>
    Boolean(
      fields.minOS ||
      fields.minCPU ||
      fields.minRAM ||
      fields.minHD ||
      fields.minGPU ||
      fields.minGPU2 ||
      fields.minVRAM ||
      fields.minDX ||
      fields.minOGL ||
      fields.recOS ||
      fields.recCPU ||
      fields.recRAM ||
      fields.recHD ||
      fields.recGPU ||
      fields.recGPU2 ||
      fields.recVRAM ||
      fields.recDX ||
      fields.recOGL
    )
  const chosen =
    parsed.find(
      (fields) => /^windows$/i.test(fields.OSfamily || '') && hasSpecs(fields)
    ) ||
    parsed.find(hasSpecs) ||
    parsed[0]

  const rows: Reqs[] = [
    reqRow('OS', chosen.minOS, chosen.recOS),
    reqRow('Processor', chosen.minCPU, chosen.recCPU),
    reqRow('Memory', chosen.minRAM, chosen.recRAM),
    reqRow(
      'Graphics',
      joinSpecs([
        chosen.minGPU,
        chosen.minGPU2,
        vram(chosen.minVRAM),
        dx(chosen.minDX),
        ogl(chosen.minOGL)
      ]),
      joinSpecs([
        chosen.recGPU,
        chosen.recGPU2,
        vram(chosen.recVRAM),
        dx(chosen.recDX),
        ogl(chosen.recOGL)
      ])
    ),
    reqRow('Storage', chosen.minHD, chosen.recHD)
  ].filter((row): row is Reqs => Boolean(row))

  return rows
}

function vram(value?: string): string {
  return value ? `${value} VRAM` : ''
}

function dx(value?: string): string {
  return value ? `DirectX ${value}` : ''
}

function ogl(value?: string): string {
  return value ? `OpenGL ${value}` : ''
}

function reqRow(
  title: string,
  minimum?: string,
  recommended?: string
): Reqs | null {
  const min = stripMarkup(minimum || '')
  const rec = stripMarkup(recommended || '')
  if (!min && !rec) return null
  return {
    title,
    minimum: min,
    recommended: rec
  }
}

function joinSpecs(parts: Array<string | undefined>): string {
  return parts
    .map((part) => stripMarkup(part || ''))
    .filter(Boolean)
    .join(', ')
}

function splitList(raw: string): string[] {
  return raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
}

function extractTemplateField(
  wikitext: string,
  templateName: string,
  field: string
): string {
  const templates = extractNamedTemplates(wikitext, templateName)
  if (!templates.length) return ''
  return parseTemplateFields(templates[0])[field] || ''
}

function extractNamedTemplates(
  wikitext: string,
  templateName: string
): string[] {
  const needle = `{{${templateName}`
  const found: string[] = []
  let from = 0
  while (from < wikitext.length) {
    const start = indexOfIgnoreCase(wikitext, needle, from)
    if (start < 0) break
    const afterName = start + needle.length
    const next = wikitext[afterName]
    if (next && !/[\s|}]/.test(next)) {
      from = afterName
      continue
    }
    const end = findTemplateEnd(wikitext, start)
    if (end < 0) break
    found.push(wikitext.slice(start, end))
    from = end
  }
  return found
}

function parseTemplateFields(template: string): Record<string, string> {
  const inner = template.replace(/^\{\{/, '').replace(/\}\}$/, '')
  const fields: Record<string, string> = {}
  const parts = splitTopLevel(inner, '|')
  for (const part of parts.slice(1)) {
    const eq = part.indexOf('=')
    if (eq < 0) continue
    const key = part.slice(0, eq).trim()
    const value = part.slice(eq + 1).trim()
    if (key) fields[key] = value
  }
  return fields
}

function splitTopLevel(text: string, separator: string): string[] {
  const parts: string[] = []
  let current = ''
  let depth = 0
  for (let i = 0; i < text.length; i++) {
    const pair = text.slice(i, i + 2)
    if (pair === '{{' || pair === '[[') {
      depth += 1
      current += pair
      i += 1
      continue
    }
    if (pair === '}}' || pair === ']]') {
      depth = Math.max(0, depth - 1)
      current += pair
      i += 1
      continue
    }
    if (text[i] === separator && depth === 0) {
      parts.push(current)
      current = ''
      continue
    }
    current += text[i]
  }
  parts.push(current)
  return parts
}

function findTemplateEnd(text: string, start: number): number {
  let depth = 0
  for (let i = start; i < text.length - 1; i++) {
    const pair = text.slice(i, i + 2)
    if (pair === '{{') {
      depth += 1
      i += 1
      continue
    }
    if (pair === '}}') {
      depth -= 1
      i += 1
      if (depth === 0) return i + 1
    }
  }
  return -1
}

function stripTemplates(text: string): string {
  let current = text
  let previous = ''
  while (current !== previous) {
    previous = current
    current = current.replace(/\{\{[^{}]*\}\}/g, ' ')
  }
  return current
}

function indexOfIgnoreCase(text: string, needle: string, from: number): number {
  return text.toLowerCase().indexOf(needle.toLowerCase(), from)
}

const namedEntities: Record<string, string> = {
  nbsp: ' ',
  amp: '&',
  quot: '"',
  apos: "'",
  lt: '<',
  gt: '>',
  rsquo: '’',
  lsquo: '‘',
  rdquo: '”',
  ldquo: '“',
  mdash: '—',
  ndash: '–',
  hellip: '…',
  eacute: 'é',
  egrave: 'è',
  agrave: 'à',
  ouml: 'ö',
  uuml: 'ü',
  auml: 'ä',
  szlig: 'ß'
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&([a-z]+);/gi, (entity, name: string) => {
      return namedEntities[name.toLowerCase()] ?? entity
    })
    .replace(/&#39;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_entity: string, hex: string) =>
      String.fromCharCode(parseInt(hex, 16))
    )
    .replace(/&#(\d+);/g, (_entity: string, code: string) =>
      String.fromCharCode(Number(code))
    )
}
