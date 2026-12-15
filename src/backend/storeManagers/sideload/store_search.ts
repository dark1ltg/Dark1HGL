import { axiosClient } from 'backend/utils'
import { logError, LogPrefix } from 'backend/logger'
import { ExtraInfo, SideloadStoreDetails, SideloadStoreHit } from 'common/types'
import { stripMarkup } from 'backend/wiki_game_info/pcgamingwiki/page_details'
import {
  extraInfoFromGog,
  extraInfoFromSteamData,
  fetchSteamAppDetails,
  isSteamPlayableGame,
  looksLikeSteamNonGameName
} from './extra_info'
import {
  purgeLegacySideloadExtraInfoKeys,
  sideloadExtraInfoStore
} from './extra_info_store'

const requestHeaders = {
  'User-Agent':
    'Dark1HGL/2.22.5 (https://github.com/dark1ltg/Dark1HGL; sideload store search)'
}

const softTitleTokens = new Set([
  '1',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
  '10',
  'special',
  'edition',
  'remastered',
  'remaster',
  'definitive',
  'complete',
  'goty',
  'anniversary',
  'game',
  'year',
  'deluxe',
  'ultimate',
  'enhanced',
  'hd',
  'vr',
  'directors',
  'director',
  'cut',
  'redux',
  'legendary',
  'collection',
  'bundle',
  'premium',
  'gold',
  'standard',
  'digital',
  'expanded'
])

export async function searchSideloadStores(
  title: string
): Promise<SideloadStoreHit[]> {
  const query = title.trim()
  if (!query) return []

  const [steam, gog] = await Promise.all([searchSteam(query), searchGog(query)])
  const hits = [...gog, ...steam].filter((hit) =>
    titleMatchesQuery(query, hit.title)
  )
  return filterWeakTitleMatches(query, hits)
}

const romanNumerals: Record<string, string> = {
  i: '1',
  ii: '2',
  iii: '3',
  iv: '4',
  v: '5',
  vi: '6',
  vii: '7',
  viii: '8',
  ix: '9',
  x: '10'
}

const titleStopWords = new Set(['the', 'a', 'an', 'of', 'and', 'for', 'to'])

export function titleMatchesQuery(query: string, title: string): boolean {
  return titleMatchScore(query, title) > 0
}

export function titleMatchScore(query: string, title: string): number {
  const queryTokens = titleTokens(query).filter(
    (token) => !titleStopWords.has(token)
  )
  if (!queryTokens.length) return 0
  const titleToks = titleTokens(title)
  const titleTokensSet = new Set(titleToks)
  if (!queryTokens.every((token) => titleTokensSet.has(token))) return 0

  if (arraysEqual(titleToks, queryTokens)) return 100

  const prefixIndex = indexOfTokenSequence(titleToks, queryTokens)
  if (prefixIndex === 0) {
    const rest = titleToks.slice(queryTokens.length)
    if (rest.every((token) => softTitleTokens.has(token))) return 90
    return 70
  }

  if (prefixIndex > 0) {
    const before = titleToks.slice(0, prefixIndex)
    const after = titleToks.slice(prefixIndex + queryTokens.length)
    if (
      after.every((token) => softTitleTokens.has(token)) &&
      before.some((token) => /^\d+$/.test(token) || romanNumerals[token])
    ) {
      return 60
    }
    if (queryTokens.length === 1) return 20
    return 40
  }

  return 20
}

export function filterWeakTitleMatches<T extends { title: string }>(
  query: string,
  hits: T[]
): T[] {
  if (!hits.length) return hits
  const scored = hits.map((hit) => ({
    hit,
    score: titleMatchScore(query, hit.title)
  }))
  const best = Math.max(...scored.map((row) => row.score))
  const threshold = best >= 90 ? 85 : 55
  return scored.filter((row) => row.score >= threshold).map((row) => row.hit)
}

function titleTokens(value: string): string[] {
  return value
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((token) => romanNumerals[token] || token)
}

function indexOfTokenSequence(haystack: string[], needle: string[]): number {
  if (!needle.length || needle.length > haystack.length) return -1
  for (let i = 0; i <= haystack.length - needle.length; i++) {
    if (needle.every((token, offset) => haystack[i + offset] === token)) {
      return i
    }
  }
  return -1
}

function arraysEqual(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((value, index) => value === b[index])
}

async function searchSteam(title: string): Promise<SideloadStoreHit[]> {
  try {
    const { data } = await axiosClient.get(
      'https://store.steampowered.com/api/storesearch/',
      {
        params: { term: title, l: 'english', cc: 'US' },
        headers: requestHeaders
      }
    )
    const items: Array<{
      type?: string
      name?: string
      id?: number
      tiny_image?: string
    }> = data?.items ?? []
    const hits = items.filter(
      (item) =>
        item.type === 'app' &&
        item.id &&
        item.name &&
        !looksLikeSteamNonGameName(item.name)
    )
    const games = await Promise.all(
      hits.map(async (item) => {
        try {
          const details = await fetchSteamAppDetails(String(item.id))
          if (!details || !isSteamPlayableGame(details)) return null
          return {
            store: 'steam' as const,
            id: String(item.id),
            title: item.name || '',
            image: item.tiny_image || ''
          }
        } catch (error) {
          logError(
            ['Steam store type check failed', error],
            LogPrefix.ExtraGameInfo
          )
          return null
        }
      })
    )
    return games.filter((hit) => hit !== null)
  } catch (error) {
    logError(['Steam store search failed', error], LogPrefix.ExtraGameInfo)
    return []
  }
}

const gogExcludedProductTypes = new Set(['dlc', 'pack'])

async function searchGog(title: string): Promise<SideloadStoreHit[]> {
  try {
    const { data } = await axiosClient.get(
      'https://catalog.gog.com/v1/catalog',
      {
        params: {
          limit: 20,
          query: `like:${title}`,
          order: 'desc:score'
        },
        headers: requestHeaders
      }
    )
    const products: Array<{
      id?: string | number
      title?: string
      productType?: string
      coverVertical?: string
      coverHorizontal?: string
    }> = data?.products ?? []
    return products
      .filter(
        (product) =>
          product.id &&
          product.title &&
          !gogExcludedProductTypes.has(
            (product.productType || '').toLowerCase()
          ) &&
          !looksLikeGogNonGameTitle(product.title)
      )
      .map((product) => ({
        store: 'gog' as const,
        id: String(product.id),
        title: product.title || '',
        image: product.coverVertical || product.coverHorizontal || ''
      }))
  } catch (error) {
    logError(['GOG store search failed', error], LogPrefix.ExtraGameInfo)
    return []
  }
}

function looksLikeGogNonGameTitle(title: string): boolean {
  return /\b(toolkit|modding tools|creation kit|redkit)\b/i.test(title)
}

export async function getSideloadStoreDetails(
  store: 'steam' | 'gog',
  id: string,
  platform?: string
): Promise<SideloadStoreDetails | null> {
  if (!id) return null
  if (store === 'gog') return gogDetails(id, platform)
  return steamDetails(id)
}

async function steamDetails(id: string): Promise<SideloadStoreDetails | null> {
  const data = await fetchSteamAppDetails(id)
  if (!data) return null
  const extra = extraInfoFromSteamData(id, data) || emptyExtra(data)
  return {
    store: 'steam',
    id,
    title: data.name || '',
    description:
      extra.about?.description || stripMarkup(data.short_description || ''),
    artSquare: `https://cdn.cloudflare.steamstatic.com/steam/apps/${id}/library_600x900.jpg`,
    artCover: data.header_image || '',
    extra
  }
}

async function gogDetails(
  id: string,
  platform?: string
): Promise<SideloadStoreDetails | null> {
  const extra = await extraInfoFromGog(id, platform)
  const product = await axiosClient
    .get(`https://api.gog.com/products/${id}`, {
      params: { locale: 'en-US' },
      headers: requestHeaders
    })
    .then((response) => response.data)
    .catch(() => null)
  const games = await axiosClient
    .get(`https://api.gog.com/v2/games/${id}`, {
      params: { locale: 'en-US' },
      headers: requestHeaders
    })
    .then((response) => response.data)
    .catch(() => null)
  if (!extra && !product && !games) return null
  const links = games?._links || {}
  return {
    store: 'gog',
    id,
    title: product?.title || games?.title || '',
    description: extra?.about?.description || '',
    artSquare:
      links.boxArtImage?.href ||
      links.icon?.href ||
      product?.images?.logo2x ||
      '',
    artCover:
      links.backgroundImage?.href ||
      product?.images?.background ||
      links.boxArtImage?.href ||
      '',
    extra: extra || {
      about: { description: '', shortDescription: '' },
      reqs: [],
      storeUrl: ''
    }
  }
}

function emptyExtra(data: {
  short_description?: string
  about_the_game?: string
}): ExtraInfo {
  const description = stripMarkup(
    data.about_the_game || data.short_description || ''
  )
  return {
    about: { description, shortDescription: description },
    reqs: [],
    storeUrl: ''
  }
}

export async function getSelectedSideloadExtraInfo(
  store: 'steam' | 'gog',
  id: string,
  appName: string,
  platform?: string,
  savedExtra?: ExtraInfo
): Promise<ExtraInfo> {
  purgeLegacySideloadExtraInfoKeys()
  const cacheKey = `${appName}:${store}:${id}`
  const cached = sideloadExtraInfoStore.get(cacheKey)
  if (cached?.about?.description) return cached

  try {
    const details = await getSideloadStoreDetails(store, id, platform)
    const extra = details?.extra || {
      about: { description: '', shortDescription: '' },
      reqs: [],
      storeUrl: ''
    }
    if (extra.about?.description) {
      sideloadExtraInfoStore.set(cacheKey, extra)
    }
    return mergeSavedExtra(extra, savedExtra)
  } catch {
    return mergeSavedExtra(
      {
        about: { description: '', shortDescription: '' },
        reqs: [],
        storeUrl: ''
      },
      savedExtra
    )
  }
}

function mergeSavedExtra(extra: ExtraInfo, saved?: ExtraInfo): ExtraInfo {
  if (!saved) return extra
  return {
    about: {
      description: extra.about?.description || saved.about?.description || '',
      shortDescription:
        extra.about?.shortDescription || saved.about?.shortDescription || ''
    },
    reqs: extra.reqs?.length ? extra.reqs : saved.reqs || [],
    genres: extra.genres?.length ? extra.genres : saved.genres,
    releaseDate: extra.releaseDate || saved.releaseDate,
    storeUrl: extra.storeUrl || saved.storeUrl,
    changelog: extra.changelog || saved.changelog
  }
}
