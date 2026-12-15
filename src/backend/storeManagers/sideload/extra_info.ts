import { axiosClient } from 'backend/utils'
import { isLinux, isMac } from 'backend/constants/environment'
import { ExtraInfo, Reqs } from 'common/types'
import { stripMarkup } from 'backend/wiki_game_info/pcgamingwiki/page_details'

const requestHeaders = {
  'User-Agent':
    'Dark1HGL/2.22.5 (https://github.com/dark1ltg/Dark1HGL; sideload extra info)'
}

export async function extraInfoFromGog(
  appName: string
): Promise<ExtraInfo | null> {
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

export interface SteamAppDetails {
  type?: string
  name?: string
  about_the_game?: string
  detailed_description?: string
  short_description?: string
  header_image?: string
  genres?: Array<{ description?: string }>
  pc_requirements?: { minimum?: string; recommended?: string }
  release_date?: { date?: string }
}

export async function fetchSteamAppDetails(
  steamId: string
): Promise<SteamAppDetails | null> {
  const { data } = await axiosClient.get(
    'https://store.steampowered.com/api/appdetails',
    {
      params: { appids: steamId, l: 'english' },
      headers: requestHeaders
    }
  )
  const app = data?.[steamId]
  if (!app?.success || !app.data) return null
  return app.data
}

export async function extraInfoFromSteam(
  steamId: string
): Promise<ExtraInfo | null> {
  const details = await fetchSteamAppDetails(steamId)
  if (!details) return null
  return extraInfoFromSteamData(steamId, details)
}

export function extraInfoFromSteamData(
  steamId: string,
  data: SteamAppDetails
): ExtraInfo | null {
  if (data.type !== 'game') return null

  const description = stripMarkup(
    data.about_the_game ||
      data.detailed_description ||
      data.short_description ||
      ''
  )
  const genres = (data.genres || [])
    .map((genre) => genre.description || '')
    .filter(Boolean)

  return {
    about: {
      description,
      shortDescription: stripMarkup(data.short_description || '')
    },
    reqs: reqsFromSteam(data.pc_requirements),
    genres,
    releaseDate: data.release_date?.date || undefined,
    storeUrl: `https://store.steampowered.com/app/${steamId}`
  }
}

function reqsFromSteam(
  requirements: { minimum?: string; recommended?: string } | undefined
): Reqs[] {
  if (!requirements) return []
  const minimum = parseSteamReqBlock(requirements.minimum || '')
  const recommended = parseSteamReqBlock(requirements.recommended || '')
  const rows = ['OS', 'Processor', 'Memory', 'Graphics', 'Storage']
    .map((title) => {
      const min = minimum[title] || ''
      const rec = recommended[title] || ''
      if (!min && !rec) return null
      return { title, minimum: min, recommended: rec }
    })
    .filter((row): row is Reqs => Boolean(row))
  return rows.length ? rows : proseRequirements(requirements)
}

const requirementLabels: Record<string, string> = {
  os: 'OS',
  'operating system': 'OS',
  'supported os': 'OS',
  processor: 'Processor',
  cpu: 'Processor',
  memory: 'Memory',
  ram: 'Memory',
  'system ram': 'Memory',
  graphics: 'Graphics',
  'video card': 'Graphics',
  'graphics card': 'Graphics',
  video: 'Graphics',
  storage: 'Storage',
  'hard disk space': 'Storage',
  'hard drive': 'Storage',
  'disk space': 'Storage'
}

function parseSteamReqBlock(html: string): Record<string, string> {
  const fields: Record<string, string> = {}
  for (const line of stripMarkup(html).split('\n')) {
    const match = line
      .trim()
      .match(
        /^(OS|Operating System|Supported OS|Processor|CPU|Memory|RAM|System RAM|Graphics|Video Card|Graphics Card|Video|Storage|Hard Disk Space|Hard Drive|Disk Space)\s*\*?\s*:\s*(.+)$/i
      )
    if (!match) continue
    const key = requirementLabels[match[1].toLowerCase()]
    if (key) fields[key] = match[2].trim()
  }
  return fields
}

function proseRequirements(
  requirements: { minimum?: string; recommended?: string } | undefined
): Reqs[] {
  const minimum = stripMarkup(requirements?.minimum || '')
  const recommended = stripMarkup(requirements?.recommended || '')
  if (!minimum && !recommended) return []
  const split = minimum.split(/\n\s*Recommended:\s*/i)
  return [
    {
      title: 'Requirements',
      minimum: (split[0] || minimum).replace(/^Minimum:\s*/i, '').trim(),
      recommended: recommended || (split[1] ? split[1].trim() : '')
    }
  ]
}
