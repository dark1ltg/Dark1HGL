import { logError, logInfo, LogPrefix } from 'backend/logger'
import { axiosClient } from 'backend/utils'
import { isLinux, isMac } from 'backend/constants/environment'
import { ExtraInfo } from 'common/types'
import {
  parsePCGamingWikiPageDetails,
  storeTitleCompatible,
  stripMarkup,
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

export async function getSideloadExtraInfo(title: string): Promise<ExtraInfo> {
  const trimmed = title.trim()
  if (!trimmed) return emptyExtraInfo

  const cached = sideloadExtraInfoStore.get(trimmed)
  if (cached?.about?.description) {
    logInfo(
      [`Using cached sideload extra info for ${trimmed}`],
      LogPrefix.ExtraGameInfo
    )
    return cached
  }

  const pending = inFlightLookups.get(trimmed)
  if (pending) return pending

  const lookup = loadSideloadExtraInfo(trimmed)
  inFlightLookups.set(trimmed, lookup)
  try {
    return await lookup
  } finally {
    inFlightLookups.delete(trimmed)
  }
}

async function loadSideloadExtraInfo(trimmed: string): Promise<ExtraInfo> {
  try {
    logInfo(
      `Getting sideload extra info for ${trimmed}`,
      LogPrefix.ExtraGameInfo
    )
    const { extra, cache } = await lookupSideloadExtraInfo(trimmed)
    if (cache) {
      sideloadExtraInfoStore.set(trimmed, extra)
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
  const wikiPage = await safeLookup(() => findExactPCGamingWikiPage(title))
  const wiki = wikiPage ? parsePCGamingWikiPageDetails(wikiPage.wikitext) : null

  const gogId =
    wiki?.gogId || (await safeLookup(() => findExactGogCatalogId(title))) || ''
  if (gogId) {
    const gogExtra = await safeLookup(() => extraInfoFromGog(gogId))
    if (gogExtra) {
      const description =
        gogExtra.about?.description ||
        (await descriptionFromMatchedSources(wiki, title))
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

  const description = await descriptionFromMatchedSources(wiki, title)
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
  return Boolean(extra.about?.description)
}

async function descriptionFromMatchedSources(
  wiki: ReturnType<typeof parsePCGamingWikiPageDetails> | null,
  title: string
): Promise<string> {
  if (wiki?.description) return wiki.description

  if (wiki?.steamId) {
    const steam = await safeLookup(() =>
      steamStoreDescription(wiki.steamId, title)
    )
    if (steam) return steam
  }

  if (wiki?.wikipedia) {
    const wikipedia = await safeLookup(() => wikipediaExtract(wiki.wikipedia))
    if (wikipedia) return wikipedia
  }

  return ''
}

async function findExactPCGamingWikiPage(
  title: string
): Promise<{ pageid: string; pageTitle: string; wikitext: string } | null> {
  const searchTitle = title.replace(' -', ':')
  const { data } = await axiosClient.get(
    'https://www.pcgamingwiki.com/w/api.php',
    {
      params: {
        action: 'query',
        list: 'search',
        srsearch: searchTitle,
        srlimit: 20,
        format: 'json'
      },
      headers: requestHeaders
    }
  )

  const results: Array<{ pageid: string | number; title?: string }> =
    data?.query?.search ?? []
  const exact = results.find((result) =>
    titlesMatch(result.title || '', searchTitle)
  )
  if (!exact?.pageid) return null

  const page = await axiosClient.get('https://www.pcgamingwiki.com/w/api.php', {
    params: {
      action: 'parse',
      format: 'json',
      pageid: exact.pageid,
      redirects: true,
      prop: 'wikitext'
    },
    headers: requestHeaders
  })

  const wikitext = page.data?.parse?.wikitext?.['*']
  const pageTitle = page.data?.parse?.title || exact.title || searchTitle
  if (!wikitext) return null
  return {
    pageid: String(exact.pageid),
    pageTitle,
    wikitext
  }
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
  const match = products.find(
    (product) =>
      titlesMatch(product.title || '', title) && product.productType !== 'dlc'
  )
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
  title: string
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
  if (app.data.name && !storeTitleCompatible(app.data.name, title)) {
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
