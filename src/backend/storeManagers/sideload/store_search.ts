import { axiosClient } from 'backend/utils'
import { logError, LogPrefix } from 'backend/logger'
import { ExtraInfo, SideloadStoreDetails, SideloadStoreHit } from 'common/types'
import { stripMarkup } from 'backend/wiki_game_info/pcgamingwiki/page_details'
import {
  extraInfoFromGog,
  extraInfoFromSteamData,
  fetchSteamAppDetails
} from './extra_info'
import { sideloadExtraInfoStore } from './extra_info_store'

const requestHeaders = {
  'User-Agent':
    'Dark1HGL/2.22.5 (https://github.com/dark1ltg/Dark1HGL; sideload store search)'
}

export async function searchSideloadStores(
  title: string
): Promise<SideloadStoreHit[]> {
  const query = title.trim()
  if (!query) return []

  const [steam, gog] = await Promise.all([searchSteam(query), searchGog(query)])
  return [...gog, ...steam].filter((hit) => titleMatchesQuery(query, hit.title))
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
  const queryTokens = titleTokens(query).filter(
    (token) => !titleStopWords.has(token)
  )
  if (!queryTokens.length) return false
  const titleTokensSet = new Set(titleTokens(title))
  return queryTokens.every((token) => titleTokensSet.has(token))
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
      (item) => item.type === 'app' && item.id && item.name
    )
    const games = await Promise.all(
      hits.map(async (item) => {
        try {
          const details = await fetchSteamAppDetails(String(item.id))
          if (details?.type !== 'game') return null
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
          product.id && product.title && product.productType !== 'dlc'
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

export async function getSideloadStoreDetails(
  store: 'steam' | 'gog',
  id: string
): Promise<SideloadStoreDetails | null> {
  if (!id) return null
  if (store === 'gog') return gogDetails(id)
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

async function gogDetails(id: string): Promise<SideloadStoreDetails | null> {
  const extra = await extraInfoFromGog(id)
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
  appName: string
): Promise<ExtraInfo> {
  const cacheKey = `${appName}:${store}:${id}`
  const cached = sideloadExtraInfoStore.get(cacheKey)
  if (cached?.about?.description) return cached

  const details = await getSideloadStoreDetails(store, id)
  const extra = details?.extra || {
    about: { description: '', shortDescription: '' },
    reqs: [],
    storeUrl: ''
  }
  if (extra.about?.description) {
    sideloadExtraInfoStore.set(cacheKey, extra)
  }
  return extra
}
