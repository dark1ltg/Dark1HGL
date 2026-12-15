import { axiosClient } from 'backend/utils'
import { libraryManagerMap } from 'backend/storeManagers'
import { getSideloadExtraInfo } from '../extra_info'

jest.mock('backend/logger')
type CacheStoreMock = { clear: () => void }

function cacheStores(): CacheStoreMock[] {
  const globalStores = globalThis as typeof globalThis & {
    __sideloadCacheStores?: CacheStoreMock[]
  }
  globalStores.__sideloadCacheStores ||= []
  return globalStores.__sideloadCacheStores
}

jest.mock('backend/cache', () => {
  return class CacheStore {
    private data = new Map<string, unknown>()
    constructor() {
      const globalStores = globalThis as typeof globalThis & {
        __sideloadCacheStores?: Array<{ clear: () => void }>
      }
      globalStores.__sideloadCacheStores ||= []
      globalStores.__sideloadCacheStores.push(this)
    }
    get(key: string) {
      return this.data.get(key)
    }
    set(key: string, value: unknown) {
      this.data.set(key, value)
    }
    clear() {
      this.data.clear()
    }
  }
})
jest.mock('backend/storeManagers', () => ({
  libraryManagerMap: {
    gog: {
      getProductApi: jest.fn(),
      getGamesData: jest.fn(),
      createReqsArray: jest.fn()
    }
  }
}))

const wikiPage = `{{Infobox game
{{Infobox game/row/taxonomy/genres | Action, RPG }}
|steam appid = 1145360
|gogcom id =
|wikipedia = Hades (video game)
}}
{{Introduction
|introduction =
}}
{{System requirements
|OSfamily = Windows
|minOS = 7 SP1
|minCPU = 2.4 GHz Dual Core
|minRAM = 4 GB
|minHD = 15 GB
|minVRAM = 1 GB
|minDX = 10
|recCPU = 3.0 GHz Dual Core
|recRAM = 8 GB
|recHD = 20 GB
|recVRAM = 2 GB
}}
`

describe('getSideloadExtraInfo', () => {
  const gog = libraryManagerMap.gog as unknown as {
    getProductApi: jest.Mock
    getGamesData: jest.Mock
    createReqsArray: jest.Mock
  }

  beforeEach(() => {
    cacheStores().forEach((store) => store.clear())
    jest.spyOn(axiosClient, 'get').mockReset()
    gog.getProductApi.mockReset()
    gog.getGamesData.mockReset()
    gog.createReqsArray.mockReset()
  })

  test('fills wiki requirements and a Wikipedia description for a non-GOG title', async () => {
    jest.spyOn(axiosClient, 'get').mockImplementation(async (url, config) => {
      const href = String(url)
      const params = (
        config as { params?: { action?: string; titles?: string } }
      )?.params
      const action = params?.action
      if (href.includes('pcgamingwiki.com') && params?.titles === 'Hades') {
        return {
          data: { query: { pages: { '1': { pageid: 1, title: 'Hades' } } } }
        } as never
      }
      if (href.includes('pcgamingwiki.com') && params?.titles) {
        return {
          data: { query: { pages: { '-1': { missing: '' } } } }
        } as never
      }
      if (href.includes('pcgamingwiki.com') && action === 'query') {
        return {
          data: { query: { search: [{ pageid: 1, title: 'Hades' }] } }
        } as never
      }
      if (href.includes('pcgamingwiki.com') && action === 'parse') {
        return {
          data: { parse: { title: 'Hades', wikitext: { '*': wikiPage } } }
        } as never
      }
      if (href.includes('catalog.gog.com')) {
        return { data: { products: [] } } as never
      }
      if (href.includes('steampowered.com')) {
        return {
          data: {
            '1145360': {
              success: true,
              data: {
                type: 'game',
                name: 'Hades',
                about_the_game:
                  'Hades is a rogue-like dungeon crawler from Supergiant Games.'
              }
            }
          }
        } as never
      }
      if (href.includes('wikipedia.org')) {
        return {
          data: {
            extract:
              'Hades is a 2020 roguelike action role-playing game developed and published by Supergiant Games.'
          }
        } as never
      }
      return { data: {} } as never
    })

    const extra = await getSideloadExtraInfo('Hades')
    expect(extra.about?.description).toContain('rogue-like dungeon crawler')
    expect(extra.genres).toEqual(['Action', 'RPG'])
    expect(extra.reqs[0]).toEqual({
      title: 'OS',
      minimum: '7 SP1',
      recommended: ''
    })
    expect(gog.getProductApi).not.toHaveBeenCalled()
  })

  test('leaves extra info empty when the wiki title does not match', async () => {
    jest.spyOn(axiosClient, 'get').mockImplementation(async (url, config) => {
      const href = String(url)
      const params = (
        config as { params?: { action?: string; titles?: string } }
      )?.params
      const action = params?.action
      if (
        href.includes('pcgamingwiki.com') &&
        params?.titles === 'Something Else'
      ) {
        return {
          data: {
            query: { pages: { '9': { pageid: 9, title: 'Something Else' } } }
          }
        } as never
      }
      if (href.includes('pcgamingwiki.com') && params?.titles) {
        return {
          data: { query: { pages: { '-1': { missing: '' } } } }
        } as never
      }
      if (href.includes('pcgamingwiki.com') && action === 'query') {
        return {
          data: { query: { search: [{ pageid: 9, title: 'Something Else' }] } }
        } as never
      }
      if (href.includes('catalog.gog.com')) {
        return {
          data: { products: [{ id: '1', title: 'Unrelated Game' }] }
        } as never
      }
      return { data: {} } as never
    })

    const extra = await getSideloadExtraInfo('My Homebrew Game')
    expect(extra).toEqual({
      about: { description: '', shortDescription: '' },
      reqs: [],
      storeUrl: ''
    })
  })

  test('does not use a Steam sequel page for a shorter title', async () => {
    jest.spyOn(axiosClient, 'get').mockImplementation(async (url, config) => {
      const href = String(url)
      const params = (
        config as { params?: { action?: string; titles?: string } }
      )?.params
      const action = params?.action
      if (href.includes('pcgamingwiki.com') && params?.titles === 'Hades') {
        return {
          data: { query: { pages: { '1': { pageid: 1, title: 'Hades' } } } }
        } as never
      }
      if (href.includes('pcgamingwiki.com') && params?.titles) {
        return {
          data: { query: { pages: { '-1': { missing: '' } } } }
        } as never
      }
      if (href.includes('pcgamingwiki.com') && action === 'query') {
        return {
          data: { query: { search: [{ pageid: 1, title: 'Hades' }] } }
        } as never
      }
      if (href.includes('pcgamingwiki.com') && action === 'parse') {
        return {
          data: { parse: { title: 'Hades', wikitext: { '*': wikiPage } } }
        } as never
      }
      if (href.includes('catalog.gog.com')) {
        return { data: { products: [] } } as never
      }
      if (href.includes('steampowered.com')) {
        return {
          data: {
            '1145360': {
              success: true,
              data: {
                type: 'game',
                name: 'Hades II',
                about_the_game: 'Hades II is a sequel.'
              }
            }
          }
        } as never
      }
      if (href.includes('wikipedia.org')) {
        return {
          data: {
            type: 'standard',
            extract:
              'Hades is a 2020 roguelike action role-playing game developed and published by Supergiant Games.'
          }
        } as never
      }
      return { data: {} } as never
    })

    const extra = await getSideloadExtraInfo('Hades')
    expect(extra.about?.description).toContain('Supergiant Games')
    expect(extra.about?.description).not.toContain('sequel')
  })

  test('does not cache a wiki match when description lookups fail', async () => {
    const get = jest.spyOn(axiosClient, 'get')
    get.mockImplementation(async (url, config) => {
      const href = String(url)
      const params = (
        config as { params?: { action?: string; titles?: string } }
      )?.params
      const action = params?.action
      if (href.includes('pcgamingwiki.com') && params?.titles === 'Hades') {
        return {
          data: { query: { pages: { '1': { pageid: 1, title: 'Hades' } } } }
        } as never
      }
      if (href.includes('pcgamingwiki.com') && params?.titles) {
        return {
          data: { query: { pages: { '-1': { missing: '' } } } }
        } as never
      }
      if (href.includes('pcgamingwiki.com') && action === 'query') {
        return {
          data: { query: { search: [{ pageid: 1, title: 'Hades' }] } }
        } as never
      }
      if (href.includes('pcgamingwiki.com') && action === 'parse') {
        return {
          data: { parse: { title: 'Hades', wikitext: { '*': wikiPage } } }
        } as never
      }
      if (href.includes('catalog.gog.com')) {
        return { data: { products: [] } } as never
      }
      if (href.includes('steampowered.com') || href.includes('wikipedia.org')) {
        throw new Error('description source down')
      }
      return { data: {} } as never
    })

    const first = await getSideloadExtraInfo('Hades')
    expect(first.reqs.length).toBeGreaterThan(0)
    expect(first.about?.description).toBe('')
    const callsAfterFirst = get.mock.calls.length

    const second = await getSideloadExtraInfo('Hades')
    expect(second.about?.description).toBe('')
    expect(get.mock.calls.length).toBeGreaterThan(callsAfterFirst)
  })

  test('keeps wiki details when a matched page redirects to a longer title', async () => {
    jest.spyOn(axiosClient, 'get').mockImplementation(async (url, config) => {
      const href = String(url)
      const params = (
        config as { params?: { action?: string; titles?: string } }
      )?.params
      const action = params?.action
      if (href.includes('pcgamingwiki.com') && params?.titles === 'FTL') {
        return {
          data: { query: { pages: { '2': { pageid: 2, title: 'FTL' } } } }
        } as never
      }
      if (href.includes('pcgamingwiki.com') && params?.titles) {
        return {
          data: { query: { pages: { '-1': { missing: '' } } } }
        } as never
      }
      if (href.includes('pcgamingwiki.com') && action === 'query') {
        return {
          data: { query: { search: [{ pageid: 2, title: 'FTL' }] } }
        } as never
      }
      if (href.includes('pcgamingwiki.com') && action === 'parse') {
        return {
          data: {
            parse: {
              title: 'FTL: Faster Than Light',
              wikitext: { '*': wikiPage }
            }
          }
        } as never
      }
      if (href.includes('catalog.gog.com')) {
        return { data: { products: [] } } as never
      }
      if (href.includes('steampowered.com')) {
        return {
          data: {
            '1145360': {
              success: true,
              data: {
                type: 'game',
                name: 'FTL: Faster Than Light',
                about_the_game: 'FTL is a spaceship rogue-like.'
              }
            }
          }
        } as never
      }
      return { data: {} } as never
    })

    const extra = await getSideloadExtraInfo('FTL')
    expect(extra.about?.description).toContain('spaceship rogue-like')
    expect(extra.reqs.length).toBeGreaterThan(0)
  })

  test('follows a wiki redirect when the library title is the short name', async () => {
    jest.spyOn(axiosClient, 'get').mockImplementation(async (url, config) => {
      const href = String(url)
      const params = (
        config as { params?: { action?: string; titles?: string } }
      )?.params
      if (href.includes('pcgamingwiki.com') && params?.titles === 'Doom') {
        return {
          data: {
            query: {
              pages: {
                '502': { pageid: 502, title: 'Doom (1993)' }
              }
            }
          }
        } as never
      }
      if (href.includes('pcgamingwiki.com') && params?.action === 'parse') {
        return {
          data: {
            parse: { title: 'Doom (1993)', wikitext: { '*': wikiPage } }
          }
        } as never
      }
      if (href.includes('catalog.gog.com')) {
        return { data: { products: [] } } as never
      }
      if (href.includes('steampowered.com')) {
        return {
          data: {
            '1145360': {
              success: true,
              data: {
                type: 'game',
                name: 'Doom',
                about_the_game: 'Doom is a 1993 first-person shooter.'
              }
            }
          }
        } as never
      }
      return { data: {} } as never
    })

    const extra = await getSideloadExtraInfo('Doom')
    expect(extra.about?.description).toContain('1993 first-person shooter')
    expect(extra.reqs.length).toBeGreaterThan(0)
  })

  test('matches an edition title to the base wiki page', async () => {
    jest.spyOn(axiosClient, 'get').mockImplementation(async (url, config) => {
      const href = String(url)
      const params = (
        config as { params?: { action?: string; titles?: string } }
      )?.params
      if (
        href.includes('pcgamingwiki.com') &&
        params?.titles === 'Hades Game of the Year Edition'
      ) {
        return {
          data: { query: { pages: { '-1': { missing: '' } } } }
        } as never
      }
      if (href.includes('pcgamingwiki.com') && params?.titles === 'Hades') {
        return {
          data: { query: { pages: { '1': { pageid: 1, title: 'Hades' } } } }
        } as never
      }
      if (href.includes('pcgamingwiki.com') && params?.titles) {
        return {
          data: { query: { pages: { '-1': { missing: '' } } } }
        } as never
      }
      if (href.includes('pcgamingwiki.com') && params?.action === 'parse') {
        return {
          data: { parse: { title: 'Hades', wikitext: { '*': wikiPage } } }
        } as never
      }
      if (href.includes('catalog.gog.com')) {
        return { data: { products: [] } } as never
      }
      if (href.includes('steampowered.com')) {
        return {
          data: {
            '1145360': {
              success: true,
              data: {
                type: 'game',
                name: 'Hades',
                about_the_game: 'Hades is a rogue-like dungeon crawler.'
              }
            }
          }
        } as never
      }
      return { data: {} } as never
    })

    const extra = await getSideloadExtraInfo('Hades Game of the Year Edition')
    expect(extra.about?.description).toContain('rogue-like dungeon crawler')
  })

  test('does not cache a description when requirements are missing', async () => {
    const get = jest.spyOn(axiosClient, 'get')
    get.mockImplementation(async (url, config) => {
      const href = String(url)
      const params = (
        config as { params?: { action?: string; titles?: string } }
      )?.params
      if (href.includes('pcgamingwiki.com') && params?.titles) {
        return {
          data: { query: { pages: { '1': { pageid: 1, title: 'Hades' } } } }
        } as never
      }
      if (href.includes('pcgamingwiki.com') && params?.action === 'parse') {
        return {
          data: {
            parse: {
              title: 'Hades',
              wikitext: {
                '*': `{{Infobox game\n|steam appid = 1145360\n}}\n{{Introduction\n|introduction = Hades is a dungeon crawler.\n}}`
              }
            }
          }
        } as never
      }
      if (href.includes('catalog.gog.com')) {
        return { data: { products: [] } } as never
      }
      return { data: {} } as never
    })

    const first = await getSideloadExtraInfo('Hades', 'app-one')
    expect(first.about?.description).toContain('dungeon crawler')
    expect(first.reqs).toEqual([])
    const callsAfterFirst = get.mock.calls.length
    await getSideloadExtraInfo('Hades', 'app-one')
    expect(get.mock.calls.length).toBeGreaterThan(callsAfterFirst)
  })

  test('loads wiki details after a colon title and a redirect collapse', async () => {
    jest.spyOn(axiosClient, 'get').mockImplementation(async (url, config) => {
      const href = String(url)
      const params = (
        config as {
          params?: { action?: string; titles?: string; list?: string }
        }
      )?.params
      if (
        href.includes('pcgamingwiki.com') &&
        params?.titles &&
        !String(params.titles).includes('|')
      ) {
        return {
          data: { query: { pages: { '-1': { missing: '' } } } }
        } as never
      }
      if (href.includes('pcgamingwiki.com') && params?.list === 'search') {
        return {
          data: {
            query: {
              search: [
                { pageid: 218908, title: 'DragonSword : Awakening' },
                { pageid: 217473, title: 'DragonSword: Awakening' }
              ]
            }
          }
        } as never
      }
      if (
        href.includes('pcgamingwiki.com') &&
        String(params?.titles || '').includes('|')
      ) {
        return {
          data: {
            query: {
              redirects: [
                {
                  from: 'DragonSword : Awakening',
                  to: 'DragonSword: Awakening'
                }
              ],
              pages: {
                '217473': {
                  pageid: 217473,
                  title: 'DragonSword: Awakening'
                }
              }
            }
          }
        } as never
      }
      if (href.includes('pcgamingwiki.com') && params?.action === 'parse') {
        return {
          data: {
            parse: {
              title: 'DragonSword: Awakening',
              wikitext: { '*': wikiPage }
            }
          }
        } as never
      }
      if (href.includes('catalog.gog.com')) {
        return { data: { products: [] } } as never
      }
      if (href.includes('steampowered.com')) {
        return {
          data: {
            '1145360': {
              success: true,
              data: {
                type: 'game',
                name: 'DragonSword : Awakening',
                about_the_game: 'DragonSword is an open-world action game.'
              }
            }
          }
        } as never
      }
      return { data: {} } as never
    })

    const extra = await getSideloadExtraInfo('DragonSword Awakening')
    expect(extra.about?.description).toContain('open-world action game')
    expect(extra.reqs.length).toBeGreaterThan(0)
  })

  test('loads wiki details for a unique subtitle prefix', async () => {
    jest.spyOn(axiosClient, 'get').mockImplementation(async (url, config) => {
      const href = String(url)
      const params = (
        config as {
          params?: { action?: string; titles?: string; list?: string }
        }
      )?.params
      if (
        href.includes('pcgamingwiki.com') &&
        params?.titles &&
        !String(params.titles).includes('|') &&
        params.titles !== 'Venus Vacation PRISM - DEAD OR ALIVE Xtreme'
      ) {
        return {
          data: { query: { pages: { '-1': { missing: '' } } } }
        } as never
      }
      if (href.includes('pcgamingwiki.com') && params?.list === 'search') {
        return {
          data: {
            query: {
              search: [
                {
                  pageid: 44,
                  title: 'Venus Vacation PRISM - DEAD OR ALIVE Xtreme'
                }
              ]
            }
          }
        } as never
      }
      if (href.includes('pcgamingwiki.com') && params?.titles) {
        return {
          data: {
            query: {
              pages: {
                '44': {
                  pageid: 44,
                  title: 'Venus Vacation PRISM - DEAD OR ALIVE Xtreme'
                }
              }
            }
          }
        } as never
      }
      if (href.includes('pcgamingwiki.com') && params?.action === 'parse') {
        return {
          data: {
            parse: {
              title: 'Venus Vacation PRISM - DEAD OR ALIVE Xtreme',
              wikitext: { '*': wikiPage }
            }
          }
        } as never
      }
      if (href.includes('catalog.gog.com')) {
        return { data: { products: [] } } as never
      }
      if (href.includes('steampowered.com')) {
        return {
          data: {
            '1145360': {
              success: true,
              data: {
                type: 'game',
                name: 'Venus Vacation PRISM - DEAD OR ALIVE Xtreme',
                about_the_game: 'Venus Vacation PRISM is a sports simulation.'
              }
            }
          }
        } as never
      }
      return { data: {} } as never
    })

    const extra = await getSideloadExtraInfo(
      'Venus Vacation Prism Dead or Alive'
    )
    expect(extra.about?.description).toContain('sports simulation')
    expect(extra.reqs.length).toBeGreaterThan(0)
  })

  test('does not fill Hades details from a Hades II wiki page', async () => {
    jest.spyOn(axiosClient, 'get').mockImplementation(async (url, config) => {
      const href = String(url)
      const params = (
        config as {
          params?: { action?: string; titles?: string; list?: string }
        }
      )?.params
      if (href.includes('pcgamingwiki.com') && params?.titles === 'Hades II') {
        return {
          data: { query: { pages: { '2': { pageid: 2, title: 'Hades II' } } } }
        } as never
      }
      if (href.includes('pcgamingwiki.com') && params?.titles) {
        return {
          data: { query: { pages: { '-1': { missing: '' } } } }
        } as never
      }
      if (href.includes('pcgamingwiki.com') && params?.list === 'search') {
        return {
          data: { query: { search: [{ pageid: 2, title: 'Hades II' }] } }
        } as never
      }
      if (href.includes('catalog.gog.com')) {
        return { data: { products: [] } } as never
      }
      return { data: {} } as never
    })

    const extra = await getSideloadExtraInfo('Hades')
    expect(extra).toEqual({
      about: { description: '', shortDescription: '' },
      reqs: [],
      storeUrl: ''
    })
  })
})
