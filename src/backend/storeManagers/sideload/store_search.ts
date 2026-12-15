import { axiosClient } from 'backend/utils'
import { logError, LogPrefix } from 'backend/logger'
import { ExtraInfo, SideloadStoreDetails, SideloadStoreHit } from 'common/types'
import { stripMarkup } from 'backend/wiki_game_info/pcgamingwiki/page_details'
import { extraInfoFromGog, extraInfoFromSteam } from './extra_info'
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
  return [...gog, ...steam]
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
    return items
      .filter((item) => item.type === 'app' && item.id && item.name)
      .map((item) => ({
        store: 'steam' as const,
        id: String(item.id),
        title: item.name || '',
        image: item.tiny_image || ''
      }))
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
  const { data } = await axiosClient.get(
    'https://store.steampowered.com/api/appdetails',
    {
      params: { appids: id, l: 'english' },
      headers: requestHeaders
    }
  )
  const app = data?.[id]
  if (!app?.success || !app.data) return null
  const extra = (await extraInfoFromSteam(id)) || emptyExtra(app.data)
  const title = app.data.name || ''
  return {
    store: 'steam',
    id,
    title,
    description:
      extra.about?.description || stripMarkup(app.data.short_description || ''),
    artSquare: `https://cdn.cloudflare.steamstatic.com/steam/apps/${id}/library_600x900.jpg`,
    artCover: app.data.header_image || '',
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
  if (cached?.about?.description && cached.reqs?.length) return cached

  const details = await getSideloadStoreDetails(store, id)
  const extra = details?.extra || {
    about: { description: '', shortDescription: '' },
    reqs: [],
    storeUrl: ''
  }
  if (extra.about?.description && extra.reqs.length) {
    sideloadExtraInfoStore.set(cacheKey, extra)
  }
  return extra
}
