import { logError, logInfo, LogPrefix } from 'backend/logger'
import { axiosClient } from 'backend/utils'
import { isLinux, isMac } from 'backend/constants/environment'
import { ExtraInfo, Reqs } from 'common/types'
import {
  stripEditionSuffix,
  stripMarkup,
  titlesCompatibleForLookup,
  titlesMatch
} from 'backend/wiki_game_info/pcgamingwiki/page_details'
import { sideloadExtraInfoStore } from './extra_info_store'

const emptyExtraInfo: ExtraInfo = {
  about: { description: '', shortDescription: '' },
  reqs: [],
  storeUrl: ''
}

const requestHeaders = {
  'User-Agent':
    'Dark1HGL/2.22.5 (https://github.com/dark1ltg/Dark1HGL; sideload extra info)'
}

const inFlightLookups = new Map<string, Promise<ExtraInfo>>()

export async function getSideloadExtraInfo(
  title: string,
  appName = ''
): Promise<ExtraInfo> {
  const trimmed = title.trim()
  if (!trimmed) return emptyExtraInfo

  const cacheKey = appName ? `${appName}:${trimmed}` : trimmed
  const cached = sideloadExtraInfoStore.get(cacheKey)
  if (cached?.about?.description && cached.reqs?.length) {
    logInfo(
      [`Using cached sideload extra info for ${trimmed}`],
      LogPrefix.ExtraGameInfo
    )
    return cached
  }

  const pending = inFlightLookups.get(cacheKey)
  if (pending) return pending

  const lookup = loadSideloadExtraInfo(trimmed, cacheKey)
  inFlightLookups.set(cacheKey, lookup)
  try {
    return await lookup
  } finally {
    inFlightLookups.delete(cacheKey)
  }
}

async function loadSideloadExtraInfo(
  trimmed: string,
  cacheKey: string
): Promise<ExtraInfo> {
  try {
    logInfo(
      `Getting sideload extra info for ${trimmed}`,
      LogPrefix.ExtraGameInfo
    )
    const { extra, cache } = await lookupSideloadExtraInfo(trimmed)
    if (cache) {
      sideloadExtraInfoStore.set(cacheKey, extra)
    }
    return extra
  } catch (error) {
    logError(
      [`Was not able to get sideload extra info for ${trimmed}`, error],
      LogPrefix.ExtraGameInfo
    )
    return emptyExtraInfo
  }
}

async function lookupSideloadExtraInfo(
  title: string
): Promise<{ extra: ExtraInfo; cache: boolean }> {
  const gogId = (await safeLookup(() => findExactGogCatalogId(title))) || ''
  if (gogId) {
    const gogExtra = await safeLookup(() => extraInfoFromGog(gogId))
    if (gogExtra) {
      return { extra: gogExtra, cache: shouldCache(gogExtra) }
    }
  }

  const steamId = await safeLookup(() => findUniqueSteamAppId(title))
  if (!steamId) return { extra: emptyExtraInfo, cache: false }

  const steamExtra = await safeLookup(() => extraInfoFromSteam(steamId, title))
  if (!steamExtra) return { extra: emptyExtraInfo, cache: false }
  return { extra: steamExtra, cache: shouldCache(steamExtra) }
}

function shouldCache(extra: ExtraInfo): boolean {
  return Boolean(extra.about?.description && extra.reqs.length)
}

async function findExactGogCatalogId(title: string): Promise<string> {
  const { data } = await axiosClient.get('https://catalog.gog.com/v1/catalog', {
    params: {
      limit: 20,
      query: `like:${title}`,
      order: 'desc:score'
    },
    headers: requestHeaders
  })

  const products: Array<{
    id?: string | number
    title?: string
    productType?: string
  }> = data?.products ?? []
  const games = products.filter((product) => product.productType !== 'dlc')
  const exact = games.filter((product) =>
    titlesMatch(product.title || '', title)
  )
  const compatible = games.filter((product) =>
    titlesCompatibleForLookup(product.title || '', title)
  )
  const match =
    exact.length === 1
      ? exact[0]
      : compatible.length === 1
        ? compatible[0]
        : null
  return match?.id ? String(match.id) : ''
}

async function extraInfoFromGog(appName: string): Promise<ExtraInfo | null> {
  const { libraryManagerMap } = await import('backend/storeManagers')
  const [product, gamesData] = await Promise.all([
    libraryManagerMap['gog'].getProductApi(appName, ['description']),
    libraryManagerMap['gog'].getGamesData(appName)
  ])

  if (!product?.data && !gamesData) return null

  const targetPlatform = isMac ? 'osx' : isLinux ? 'windows' : 'windows'
  const reqs = await libraryManagerMap['gog'].createReqsArray(
    appName,
    targetPlatform
  )
  const description = stripMarkup(
    product?.data?.description?.full ||
      product?.data?.description?.lead ||
      gamesData?.description ||
      ''
  )
  const productGenres =
    gamesData?._embedded?.product?.genres?.map(
      (genre: { name?: string }) => genre.name || ''
    ) || []
  const tagGenres =
    gamesData?._embedded?.tags?.map(
      (tag: { name?: string }) => tag.name || ''
    ) || []
  const genres = [...new Set([...productGenres, ...tagGenres].filter(Boolean))]

  return {
    about: {
      description,
      shortDescription: stripMarkup(product?.data?.description?.lead || '')
    },
    reqs: Array.isArray(reqs) ? reqs : [],
    genres,
    storeUrl: product?.data?.links?.product_card || '',
    releaseDate: gamesData?._embedded?.product?.globalReleaseDate?.substring(
      0,
      19
    )
  }
}

interface SteamSearchItem {
  type?: string
  name?: string
  id?: number
}

async function findUniqueSteamAppId(title: string): Promise<string> {
  const direct = await uniqueSteamMatch(title)
  if (direct) return direct

  const base = stripEditionSuffix(title)
  if (base && base !== title) return uniqueSteamMatch(base)
  return ''
}

async function uniqueSteamMatch(title: string): Promise<string> {
  const { data } = await axiosClient.get(
    'https://store.steampowered.com/api/storesearch/',
    {
      params: { term: title, l: 'english', cc: 'US' },
      headers: requestHeaders
    }
  )
  const items: SteamSearchItem[] = data?.items ?? []
  const games = items.filter(
    (item) =>
      item.id &&
      item.name &&
      item.type === 'app' &&
      !isSteamExtra(item.name, title)
  )

  const exact = games.filter((item) => titlesMatch(item.name || '', title))
  if (exact.length === 1) return String(exact[0].id)
  if (exact.length > 1) return ''

  const compatible = games.filter((item) =>
    titlesCompatibleForLookup(item.name || '', title)
  )
  if (compatible.length === 1) return String(compatible[0].id)
  if (compatible.length > 1) return ''

  const owned = games.filter((item) =>
    steamNameHasOwnerPrefix(item.name || '', title)
  )
  if (owned.length === 1) return String(owned[0].id)
  return ''
}

function isSteamExtra(storeName: string, libraryTitle: string): boolean {
  const store = normalizeSteamName(storeName)
  const library = normalizeSteamName(libraryTitle)
  const extras = ['dlc', 'demo', 'soundtrack', 'toolkit']
  return extras.some((word) => store.includes(word) && !library.includes(word))
}

function steamNameHasOwnerPrefix(
  storeName: string,
  libraryTitle: string
): boolean {
  const store = normalizeSteamName(storeName)
  const library = normalizeSteamName(libraryTitle)
  if (!store || !library || store === library) return false
  if (!store.endsWith(` ${library}`)) return false
  const prefix = store.slice(0, store.length - library.length).trim()
  return /^[a-z0-9]+(?: [a-z0-9]+){0,2} s$/.test(prefix)
}

function normalizeSteamName(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

async function extraInfoFromSteam(
  steamId: string,
  title: string
): Promise<ExtraInfo | null> {
  const { data } = await axiosClient.get(
    'https://store.steampowered.com/api/appdetails',
    {
      params: { appids: steamId, l: 'english' },
      headers: requestHeaders
    }
  )
  const app = data?.[steamId]
  if (!app?.success || app.data?.type !== 'game') return null
  const storeName = app.data.name || ''
  if (
    storeName &&
    !titlesMatch(storeName, title) &&
    !titlesCompatibleForLookup(storeName, title) &&
    !steamNameHasOwnerPrefix(storeName, title) &&
    !titlesMatch(storeName, stripEditionSuffix(title)) &&
    !steamNameHasOwnerPrefix(storeName, stripEditionSuffix(title))
  ) {
    return null
  }

  const description = stripMarkup(
    app.data.about_the_game ||
      app.data.detailed_description ||
      app.data.short_description ||
      ''
  )
  const genres = (app.data.genres || [])
    .map((genre: { description?: string }) => genre.description || '')
    .filter(Boolean)

  return {
    about: {
      description,
      shortDescription: stripMarkup(app.data.short_description || '')
    },
    reqs: reqsFromSteam(app.data.pc_requirements),
    genres,
    storeUrl: `https://store.steampowered.com/app/${steamId}`
  }
}

function reqsFromSteam(
  requirements: { minimum?: string; recommended?: string } | undefined
): Reqs[] {
  if (!requirements) return []
  const minimum = parseSteamReqBlock(requirements.minimum || '')
  const recommended = parseSteamReqBlock(requirements.recommended || '')
  return ['OS', 'Processor', 'Memory', 'Graphics', 'Storage']
    .map((title) => {
      const min = minimum[title] || ''
      const rec = recommended[title] || ''
      if (!min && !rec) return null
      return { title, minimum: min, recommended: rec }
    })
    .filter((row): row is Reqs => Boolean(row))
}

function parseSteamReqBlock(html: string): Record<string, string> {
  const fields: Record<string, string> = {}
  for (const line of stripMarkup(html).split('\n')) {
    const match = line
      .trim()
      .match(/^(OS|Processor|Memory|Graphics|Storage)\s*\*?\s*:\s*(.+)$/i)
    if (!match) continue
    const raw = match[1].toLowerCase()
    const key = raw === 'os' ? 'OS' : raw[0].toUpperCase() + raw.slice(1)
    fields[key] = match[2].trim()
  }
  return fields
}

async function safeLookup<T>(fn: () => Promise<T>): Promise<T | null> {
  try {
    return await fn()
  } catch (error) {
    logError(
      ['Sideload extra info lookup failed', error],
      LogPrefix.ExtraGameInfo
    )
    return null
  }
}
