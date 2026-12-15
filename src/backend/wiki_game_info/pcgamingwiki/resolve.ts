import { axiosClient } from 'backend/utils'
import {
  stripEditionSuffix,
  titleContainsLibraryPhrase,
  titlesCompatibleForLookup,
  titlesMatch,
  titlesUniquePrefixMatch
} from './page_details'

const requestHeaders = {
  'User-Agent':
    'Dark1HGL/2.22.5 (https://github.com/dark1ltg/Dark1HGL; sideload extra info)'
}

interface ResolvedPCGamingWikiPage {
  pageid: string
  pageTitle: string
  wikitext: string
}

export async function resolvePCGamingWikiPage(
  title: string
): Promise<ResolvedPCGamingWikiPage | null> {
  const trimmed = title.trim()
  if (!trimmed) return null

  for (const candidate of lookupTitles(trimmed)) {
    const resolved = await resolveTitleQuery(candidate)
    if (!resolved) continue
    if (await anotherGameUsesName(trimmed, resolved.pageid)) return null
    return resolved
  }

  const searched = await resolveSearchTitle(trimmed)
  if (searched) return searched

  const base = stripEditionSuffix(trimmed)
  if (base && base !== trimmed) {
    return resolveSearchTitle(base, trimmed)
  }
  return null
}

function lookupTitles(title: string): string[] {
  const titles = new Set<string>()
  const add = (value: string) => {
    const next = value.trim()
    if (next) titles.add(next)
  }

  add(title)
  add(title.replace(' -', ':'))
  if (!/^the\s+/i.test(title)) add(`The ${title}`)
  else add(title.replace(/^the\s+/i, ''))

  const base = stripEditionSuffix(title)
  if (base && base !== title) {
    add(base)
    add(base.replace(' -', ':'))
    if (!/^the\s+/i.test(base)) add(`The ${base}`)
  }
  return [...titles]
}

async function resolveTitleQuery(
  candidate: string
): Promise<ResolvedPCGamingWikiPage | null> {
  const { data } = await axiosClient.get(
    'https://www.pcgamingwiki.com/w/api.php',
    {
      params: {
        action: 'query',
        titles: candidate,
        redirects: 1,
        prop: 'pageprops',
        format: 'json'
      },
      headers: requestHeaders
    }
  )

  const pages: Record<
    string,
    {
      pageid?: number
      ns?: number
      title?: string
      missing?: string
      pageprops?: { disambiguation?: string; title?: string }
    }
  > = data?.query?.pages ?? {}
  const page = Object.values(pages).find(
    (entry) => entry.pageid && entry.pageid > 0 && entry.missing === undefined
  )
  if (
    !page?.pageid ||
    page.pageprops?.disambiguation !== undefined ||
    !isGameNamespace(page)
  ) {
    return null
  }
  return loadPage(String(page.pageid), page.title || candidate)
}

async function resolveSearchTitle(
  searchTitle: string,
  libraryTitle = searchTitle
): Promise<ResolvedPCGamingWikiPage | null> {
  const hits = await searchHits(searchTitle)
  if (!hits.length) return null

  const pages = await canonicalizeSearchHits(hits)
  const chosen = chooseUniqueSearchPage(pages, libraryTitle)
  if (!chosen) return null
  return loadPage(chosen.pageid, chosen.pageTitle)
}

interface SearchHit {
  pageid?: string | number
  title?: string
}

async function searchHits(searchTitle: string): Promise<SearchHit[]> {
  const plainQueries = searchQueries(searchTitle)
  const queries = [
    plainQueries[0],
    ...apostropheQueries(searchTitle),
    ...plainQueries.slice(1)
  ].filter((query): query is string => Boolean(query))
  for (const query of queries) {
    const { data } = await axiosClient.get(
      'https://www.pcgamingwiki.com/w/api.php',
      {
        params: {
          action: 'query',
          list: 'search',
          srsearch: query,
          srlimit: 20,
          format: 'json'
        },
        headers: requestHeaders
      }
    )
    const results: Array<{ pageid?: string | number; title?: string }> =
      data?.query?.search ?? []
    const hits = results.filter((result) => result.pageid && result.title)
    if (hits.length) return hits
  }
  return []
}

function apostropheQueries(title: string): string[] {
  const tokens = title.trim().split(/\s+/).filter(Boolean)
  const queries: string[] = []
  for (let index = 0; index < tokens.length; index++) {
    const token = tokens[index]
    if (!/^[A-Za-z]{3,}s$/.test(token) || /ss$/i.test(token)) continue
    const next = [...tokens]
    next[index] = `${token.slice(0, -1)}'s`
    queries.push(next.join(' '))
  }
  return queries
}

async function anotherGameUsesName(
  libraryTitle: string,
  pageid: string
): Promise<boolean> {
  try {
    const hits = await searchHits(libraryTitle)
    if (!hits.length) return false
    const pages = await canonicalizeSearchHits(hits)
    return pages.some(
      (page) =>
        page.pageid !== pageid && pageUsesLibraryName(page, libraryTitle)
    )
  } catch {
    return false
  }
}

function pageUsesLibraryName(
  page: CanonicalWikiPage,
  libraryTitle: string
): boolean {
  const names = [page.searchTitle, page.pageTitle, page.displayTitle]
  if (names.some((name) => name && titlesMatch(name, libraryTitle))) return true

  const pageTitle = withoutLeadingThe(
    page.pageTitle
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim()
  )
  const library = withoutLeadingThe(
    libraryTitle
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim()
  )
  if (!pageTitle.startsWith(`${library} `)) return false
  return /^\d{4}$/.test(pageTitle.slice(library.length).trim())
}

function withoutLeadingThe(title: string): string {
  return title.startsWith('the ') ? title.slice(4) : title
}

function searchQueries(title: string): string[] {
  const queries = new Set<string>()
  const base = title.replace(' -', ':').trim()
  if (base) queries.add(base)

  const tokens = base.split(/\s+/).filter(Boolean)
  for (let index = 0; index < tokens.length - 1; index++) {
    const joined = [...tokens]
    joined.splice(index, 2, `${tokens[index]}${tokens[index + 1]}`)
    queries.add(joined.join(' '))
  }
  return [...queries]
}

function isGameNamespace(page: { ns?: number; title?: string }): boolean {
  if (page.ns !== undefined && page.ns !== 0) return false
  return !/^series:/i.test(page.title || '')
}

interface CanonicalWikiPage {
  pageid: string
  pageTitle: string
  searchTitle: string
  displayTitle: string
}

async function canonicalizeSearchHits(
  hits: SearchHit[]
): Promise<CanonicalWikiPage[]> {
  const titles = [
    ...new Set(
      hits
        .map((hit) => hit.title)
        .filter((title): title is string => Boolean(title))
    )
  ]
  if (!titles.length) return []

  const { data } = await axiosClient.get(
    'https://www.pcgamingwiki.com/w/api.php',
    {
      params: {
        action: 'query',
        titles: titles.join('|'),
        redirects: 1,
        prop: 'pageprops',
        format: 'json'
      },
      headers: requestHeaders
    }
  )

  const aliases = new Map<string, string>()
  const addAlias = (from?: string, to?: string) => {
    if (from && to) aliases.set(titleKey(from), to)
  }
  for (const entry of data?.query?.normalized ?? []) {
    addAlias(entry.from, entry.to)
  }
  for (const entry of data?.query?.redirects ?? []) {
    addAlias(entry.from, entry.to)
  }

  const pages: Record<
    string,
    {
      pageid?: number
      ns?: number
      title?: string
      missing?: string
      pageprops?: { disambiguation?: string; title?: string }
    }
  > = data?.query?.pages ?? {}
  const pagesByTitle = new Map(
    Object.values(pages)
      .filter((page) => page.title)
      .map((page) => [titleKey(page.title as string), page])
  )

  const follow = (title: string): string => {
    const seen = new Set<string>()
    let current = title
    while (!seen.has(titleKey(current))) {
      seen.add(titleKey(current))
      const next = aliases.get(titleKey(current))
      if (!next) break
      current = next
    }
    return current
  }

  const canonical: CanonicalWikiPage[] = []
  for (const hit of hits) {
    const searchTitle = hit.title || ''
    const canonicalTitle = follow(searchTitle)
    const page = pagesByTitle.get(titleKey(canonicalTitle))
    if (
      !page?.pageid ||
      page.pageid < 1 ||
      page.missing !== undefined ||
      page.pageprops?.disambiguation !== undefined ||
      !isGameNamespace(page)
    ) {
      continue
    }
    const pageid = String(page.pageid)
    const existing = canonical.find((entry) => entry.pageid === pageid)
    if (existing) {
      if (
        titlesMatch(searchTitle, existing.searchTitle) ||
        titlesMatch(searchTitle, existing.pageTitle)
      ) {
        existing.searchTitle = searchTitle
      }
      continue
    }
    canonical.push({
      pageid,
      pageTitle: page.title || canonicalTitle,
      searchTitle,
      displayTitle: page.pageprops?.title || ''
    })
  }
  return canonical
}

function titleKey(title: string): string {
  return title.trim().toLowerCase()
}

function chooseUniqueSearchPage(
  pages: CanonicalWikiPage[],
  libraryTitle: string
): CanonicalWikiPage | null {
  const exact = pages.filter((page) => pageUsesLibraryName(page, libraryTitle))
  if (exact.length === 1) return exact[0]
  if (exact.length > 1) return null

  const compatible = pages.filter(
    (page) =>
      titlesCompatibleForLookup(page.searchTitle, libraryTitle) ||
      titlesCompatibleForLookup(page.pageTitle, libraryTitle)
  )
  if (compatible.length === 1) return compatible[0]
  if (compatible.length > 1) return null

  const prefix = pages.filter(
    (page) =>
      titlesUniquePrefixMatch(page.searchTitle, libraryTitle) ||
      titlesUniquePrefixMatch(page.pageTitle, libraryTitle)
  )
  if (prefix.length !== 1) return null

  const chosen = prefix[0]
  const anotherGameFits = pages.some(
    (page) =>
      page.pageid !== chosen.pageid &&
      (titleContainsLibraryPhrase(page.searchTitle, libraryTitle) ||
        titleContainsLibraryPhrase(page.pageTitle, libraryTitle))
  )
  return anotherGameFits ? null : chosen
}

async function loadPage(
  pageid: string,
  fallbackTitle: string
): Promise<ResolvedPCGamingWikiPage | null> {
  const page = await axiosClient.get('https://www.pcgamingwiki.com/w/api.php', {
    params: {
      action: 'parse',
      format: 'json',
      pageid,
      redirects: true,
      prop: 'wikitext|properties'
    },
    headers: requestHeaders
  })

  const wikitext = page.data?.parse?.wikitext?.['*']
  const pageTitle = page.data?.parse?.title || fallbackTitle
  if (!wikitext) return null
  if (!isGameNamespace({ title: pageTitle })) return null
  if (wikitext.includes('__DISAMBIG__')) return null
  const properties = page.data?.parse?.properties
  if (
    properties &&
    !Array.isArray(properties) &&
    properties.disambiguation !== undefined
  ) {
    return null
  }
  return { pageid, pageTitle, wikitext }
}
