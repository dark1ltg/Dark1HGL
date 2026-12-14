import { axiosClient } from 'backend/utils'
import {
  stripEditionSuffix,
  titlesCompatibleForLookup,
  titlesMatch
} from './page_details'

const requestHeaders = {
  'User-Agent':
    'Dark1HGL/2.22.5 (https://github.com/dark1ltg/Dark1HGL; sideload extra info)'
}

export interface ResolvedPCGamingWikiPage {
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
    if (resolved) return resolved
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
      title?: string
      missing?: string
      pageprops?: { disambiguation?: string }
    }
  > = data?.query?.pages ?? {}
  const page = Object.values(pages).find(
    (entry) => entry.pageid && entry.pageid > 0 && entry.missing === undefined
  )
  if (!page?.pageid || page.pageprops?.disambiguation !== undefined) {
    return null
  }
  return loadPage(String(page.pageid), page.title || candidate)
}

async function resolveSearchTitle(
  searchTitle: string,
  libraryTitle = searchTitle
): Promise<ResolvedPCGamingWikiPage | null> {
  const { data } = await axiosClient.get(
    'https://www.pcgamingwiki.com/w/api.php',
    {
      params: {
        action: 'query',
        list: 'search',
        srsearch: searchTitle.replace(' -', ':'),
        srlimit: 20,
        format: 'json'
      },
      headers: requestHeaders
    }
  )

  const results: Array<{ pageid?: string | number; title?: string }> =
    data?.query?.search ?? []
  const compatible = results.filter((result) =>
    titlesCompatibleForLookup(result.title || '', libraryTitle)
  )
  const exact = compatible.filter((result) =>
    titlesMatch(result.title || '', libraryTitle)
  )
  const chosen =
    exact.length === 1
      ? exact[0]
      : compatible.length === 1
        ? compatible[0]
        : null
  if (!chosen?.pageid) return null
  return loadPage(String(chosen.pageid), chosen.title || searchTitle)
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
