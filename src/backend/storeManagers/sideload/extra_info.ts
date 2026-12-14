import { logError, logInfo, LogPrefix } from 'backend/logger'
import { axiosClient } from 'backend/utils'
import { isLinux, isMac } from 'backend/constants/environment'
import { ExtraInfo } from 'common/types'
import {
  parsePCGamingWikiPageDetails,
  storeTitleCompatible,
  stripMarkup,
  titlesCompatibleForLookup,
  titlesMatch
} from 'backend/wiki_game_info/pcgamingwiki/page_details'
import { resolvePCGamingWikiPage } from 'backend/wiki_game_info/pcgamingwiki/resolve'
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
  const wikiPage = await safeLookup(() => resolvePCGamingWikiPage(title))
  const wiki = wikiPage ? parsePCGamingWikiPageDetails(wikiPage.wikitext) : null
  const wikiPageTitle = wikiPage?.pageTitle || title

  const gogId =
    wiki?.gogId || (await safeLookup(() => findExactGogCatalogId(title))) || ''
  if (gogId) {
    const gogExtra = await safeLookup(() => extraInfoFromGog(gogId))
    if (gogExtra) {
      const description =
        gogExtra.about?.description ||
        (await descriptionFromMatchedSources(wiki, title, wikiPageTitle))
      const extra: ExtraInfo = {
        ...gogExtra,
        genres: gogExtra.genres?.length ? gogExtra.genres : wiki?.genres,
        about: {
          description,
          shortDescription: gogExtra.about?.shortDescription || ''
        },
        reqs: gogExtra.reqs.length ? gogExtra.reqs : wiki?.reqs || []
      }
      return { extra, cache: shouldCache(extra) }
    }
  }

  if (!wiki) return { extra: emptyExtraInfo, cache: false }

  const description = await descriptionFromMatchedSources(
    wiki,
    title,
    wikiPageTitle
  )
  const extra: ExtraInfo = {
    about: {
      description,
      shortDescription: ''
    },
    reqs: wiki.reqs,
    genres: wiki.genres,
    storeUrl: ''
  }
  return { extra, cache: shouldCache(extra) }
}

function shouldCache(extra: ExtraInfo): boolean {
  return Boolean(extra.about?.description && extra.reqs.length)
}

async function descriptionFromMatchedSources(
  wiki: ReturnType<typeof parsePCGamingWikiPageDetails> | null,
  title: string,
  wikiPageTitle: string
): Promise<string> {
  if (wiki?.description) return wiki.description

  if (wiki?.steamId) {
    const steam = await safeLookup(() =>
      steamStoreDescription(wiki.steamId, title, wikiPageTitle)
    )
    if (steam) return steam
  }

  if (wiki?.wikipedia) {
    const wikipedia = await safeLookup(() => wikipediaExtract(wiki.wikipedia))
    if (wikipedia) return wikipedia
  }

  return ''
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

async function wikipediaExtract(article: string): Promise<string> {
  const { data } = await axiosClient.get(
    `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(
      article.replaceAll(' ', '_')
    )}`,
    { headers: requestHeaders }
  )
  if (data?.type === 'disambiguation') return ''
  return stripMarkup(data?.extract || '')
}

async function steamStoreDescription(
  steamId: string,
  title: string,
  wikiPageTitle: string
): Promise<string> {
  const { data } = await axiosClient.get(
    'https://store.steampowered.com/api/appdetails',
    {
      params: { appids: steamId, l: 'english' },
      headers: requestHeaders
    }
  )
  const app = data?.[steamId]
  if (!app?.success || app.data?.type !== 'game') return ''
  if (
    app.data.name &&
    !storeTitleCompatible(app.data.name, title) &&
    !titlesMatch(app.data.name, wikiPageTitle) &&
    !storeTitleCompatible(app.data.name, wikiPageTitle)
  ) {
    return ''
  }
  return stripMarkup(
    app.data.about_the_game ||
      app.data.detailed_description ||
      app.data.short_description ||
      ''
  )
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
