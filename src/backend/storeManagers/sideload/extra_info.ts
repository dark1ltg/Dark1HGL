import { axiosClient } from 'backend/utils'
import { isLinux, isMac } from 'backend/constants/environment'
import { ExtraInfo, Reqs } from 'common/types'
import { stripMarkup } from 'backend/wiki_game_info/pcgamingwiki/page_details'

const requestHeaders = {
  'User-Agent':
    'Dark1HGL/2.22.5 (https://github.com/dark1ltg/Dark1HGL; sideload extra info)'
}

const steamAppDetailsCache = new Map<string, SteamAppDetails | null>()

export async function extraInfoFromGog(
  appName: string,
  installPlatform?: string
): Promise<ExtraInfo | null> {
  const { libraryManagerMap } = await import('backend/storeManagers')
  const [product, gamesData] = await Promise.all([
    libraryManagerMap['gog'].getProductApi(appName, ['description']),
    libraryManagerMap['gog'].getGamesData(appName)
  ])

  if (!product?.data && !gamesData) return null

  const targetPlatform = gogRequirementsPlatform(installPlatform)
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

export function gogRequirementsPlatform(
  installPlatform?: string
): 'windows' | 'osx' | 'linux' {
  const normalized = (installPlatform || '').toLowerCase()
  if (normalized === 'osx' || normalized === 'mac') return 'osx'
  if (normalized === 'linux') return 'linux'
  if (normalized === 'windows' || normalized === 'win32') return 'windows'
  if (isMac) return 'osx'
  // Linux sideloads are usually Windows exes under Wine unless marked linux.
  if (isLinux) return 'windows'
  return 'windows'
}

export interface SteamAppDetails {
  type?: string
  name?: string
  about_the_game?: string
  detailed_description?: string
  short_description?: string
  header_image?: string
  genres?: Array<{ description?: string }>
  categories?: Array<{ description?: string }>
  pc_requirements?: { minimum?: string; recommended?: string }
  release_date?: { date?: string }
}

const steamSoftwareGenres = new Set([
  'game development',
  'animation & modeling',
  'design & illustration',
  'photo editing',
  'utilities',
  'web publishing',
  'video production',
  'audio production',
  'software training',
  'accounting'
])

export function looksLikeSteamNonGameName(name: string): boolean {
  return /\b(soundtrack|ost\b|demo\b|dlc\b|creation kit|redkit|script extender|\bskse\b|artbook|wallpaper|playtest|modding tools|\bsdk\b|server files|dedicated server)\b/i.test(
    name
  )
}

export function isSteamPlayableGame(data: SteamAppDetails): boolean {
  if (data.type !== 'game') return false
  if (looksLikeSteamNonGameName(data.name || '')) return false
  const genres = (data.genres || [])
    .map((genre) => (genre.description || '').toLowerCase())
    .filter(Boolean)
  if (genres.some((genre) => steamSoftwareGenres.has(genre))) return false
  return true
}

export async function fetchSteamAppDetails(
  steamId: string
): Promise<SteamAppDetails | null> {
  if (steamAppDetailsCache.has(steamId)) {
    return steamAppDetailsCache.get(steamId) || null
  }

  try {
    const { data } = await axiosClient.get(
      'https://store.steampowered.com/api/appdetails',
      {
        params: { appids: steamId, l: 'english' },
        headers: requestHeaders
      }
    )
    const app = data?.[steamId]
    if (!app?.success || !app.data) {
      steamAppDetailsCache.set(steamId, null)
      return null
    }
    steamAppDetailsCache.set(steamId, app.data)
    return app.data
  } catch {
    steamAppDetailsCache.set(steamId, null)
    return null
  }
}

/** Test helper: clear the in-memory Steam appdetails cache. */
export function clearSteamAppDetailsCache() {
  steamAppDetailsCache.clear()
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
  if (!isSteamPlayableGame(data)) return null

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
    releaseDate: parseSteamReleaseDate(data.release_date?.date) || undefined,
    storeUrl: `https://store.steampowered.com/app/${steamId}`
  }
}

export function parseSteamReleaseDate(
  value: string | undefined
): string | null {
  if (!value) return null
  const trimmed = value.trim()
  if (!trimmed) return null
  if (/coming soon|to be announced|tba|\bq[1-4]\b/i.test(trimmed)) {
    return null
  }

  const monthDayYear = trimmed.match(/^([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{4})$/)
  if (monthDayYear) {
    const normalized = `${monthDayYear[1]} ${monthDayYear[2]}, ${monthDayYear[3]}`
    const parsed = new Date(normalized)
    if (!Number.isNaN(parsed.getTime())) {
      return normalized
    }
  }

  const dayMonthYear = trimmed.match(/^(\d{1,2})\s+([A-Za-z]+),?\s+(\d{4})$/)
  if (dayMonthYear) {
    const parsed = new Date(
      `${dayMonthYear[2]} ${dayMonthYear[1]}, ${dayMonthYear[3]}`
    )
    if (!Number.isNaN(parsed.getTime())) {
      return `${dayMonthYear[2]} ${dayMonthYear[1]}, ${dayMonthYear[3]}`
    }
  }

  const yearOnly = trimmed.match(/^(\d{4})$/)
  if (yearOnly) return yearOnly[1]

  const fallback = new Date(trimmed)
  if (!Number.isNaN(fallback.getTime())) return trimmed
  return null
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
