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

const steamRequirements = {
  minimum:
    '<strong>Minimum:</strong><br><ul class="bb_ul"><li><strong>OS:</strong> Windows 10<br></li><li><strong>Processor:</strong> Dual Core<br></li><li><strong>Memory:</strong> 4 GB RAM<br></li><li><strong>Graphics:</strong> GTX 660<br></li><li><strong>Storage:</strong> 15 GB<br></li></ul>',
  recommended:
    '<strong>Recommended:</strong><br><ul class="bb_ul"><li><strong>OS:</strong> Windows 11<br></li><li><strong>Processor:</strong> Quad Core<br></li><li><strong>Memory:</strong> 8 GB RAM<br></li><li><strong>Graphics:</strong> GTX 970<br></li><li><strong>Storage:</strong> 20 GB<br></li></ul>'
}

function steamGame(id: string, name: string, description: string) {
  return {
    [id]: {
      success: true,
      data: {
        type: 'game',
        name,
        about_the_game: description,
        short_description: description,
        genres: [{ description: 'Action' }, { description: 'RPG' }],
        pc_requirements: steamRequirements
      }
    }
  }
}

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

  test('fills Steam description, genres, and requirements for a unique Steam title', async () => {
    jest.spyOn(axiosClient, 'get').mockImplementation(async (url) => {
      const href = String(url)
      if (href.includes('catalog.gog.com')) {
        return { data: { products: [] } } as never
      }
      if (href.includes('storesearch')) {
        return {
          data: {
            items: [
              { type: 'app', name: 'Hades II', id: 1145350 },
              { type: 'app', name: 'Hades', id: 1145360 },
              { type: 'app', name: 'Hades Original Soundtrack', id: 1206340 }
            ]
          }
        } as never
      }
      if (href.includes('appdetails')) {
        return {
          data: steamGame(
            '1145360',
            'Hades',
            'Hades is a rogue-like dungeon crawler from Supergiant Games.'
          )
        } as never
      }
      return { data: {} } as never
    })

    const extra = await getSideloadExtraInfo('Hades')
    expect(extra.about?.description).toContain('rogue-like dungeon crawler')
    expect(extra.genres).toEqual(['Action', 'RPG'])
    expect(extra.reqs[0]).toEqual({
      title: 'OS',
      minimum: 'Windows 10',
      recommended: 'Windows 11'
    })
    expect(extra.storeUrl).toBe('https://store.steampowered.com/app/1145360')
    expect(gog.getProductApi).not.toHaveBeenCalled()
  })

  test('matches a dropped apostrophe and a publisher prefix on Steam', async () => {
    jest.spyOn(axiosClient, 'get').mockImplementation(async (url, config) => {
      const href = String(url)
      const term = (config as { params?: { term?: string } })?.params?.term
      if (href.includes('catalog.gog.com')) {
        return { data: { products: [] } } as never
      }
      if (href.includes('storesearch') && term === 'Civilization VI') {
        return {
          data: {
            items: [
              { type: 'app', name: 'Sid Meier’s Civilization® VI', id: 289070 },
              {
                type: 'app',
                name: "Sid Meier's Civilization VII",
                id: 1295660
              },
              {
                type: 'app',
                name: "Sid Meier's Civilization® VI: Gathering Storm",
                id: 947510
              }
            ]
          }
        } as never
      }
      if (href.includes('storesearch') && term === 'Baldurs Gate 3') {
        return {
          data: {
            items: [
              { type: 'app', name: "Baldur's Gate 3", id: 1086940 },
              {
                type: 'app',
                name: "Baldur's Gate 3 - Digital Deluxe Edition DLC",
                id: 2378500
              }
            ]
          }
        } as never
      }
      if (href.includes('appdetails')) {
        const appids = (config as { params?: { appids?: string } })?.params
          ?.appids
        if (appids === '289070') {
          return {
            data: steamGame(
              '289070',
              'Sid Meier’s Civilization® VI',
              'Civilization VI is a turn-based strategy game.'
            )
          } as never
        }
        return {
          data: steamGame(
            '1086940',
            "Baldur's Gate 3",
            "Baldur's Gate 3 is a role-playing game."
          )
        } as never
      }
      return { data: {} } as never
    })

    const civ = await getSideloadExtraInfo('Civilization VI')
    expect(civ.about?.description).toContain('turn-based strategy')
    const baldur = await getSideloadExtraInfo('Baldurs Gate 3')
    expect(baldur.about?.description).toContain('role-playing game')
  })

  test('leaves extra info empty when Steam has no unique game', async () => {
    jest.spyOn(axiosClient, 'get').mockImplementation(async (url) => {
      const href = String(url)
      if (href.includes('catalog.gog.com')) {
        return {
          data: { products: [{ id: '1', title: 'Unrelated Game' }] }
        } as never
      }
      if (href.includes('storesearch')) {
        return {
          data: {
            items: [
              { type: 'app', name: 'DEAD OR ALIVE 6 Last Round', id: 4144680 },
              {
                type: 'app',
                name: 'DEAD OR ALIVE 5 Last Round: Core Fighters',
                id: 311730
              }
            ]
          }
        } as never
      }
      return { data: {} } as never
    })

    const extra = await getSideloadExtraInfo('Dead or Alive')
    expect(extra).toEqual({
      about: { description: '', shortDescription: '' },
      reqs: [],
      storeUrl: ''
    })
  })

  test('does not use a Steam sequel for a shorter title', async () => {
    jest.spyOn(axiosClient, 'get').mockImplementation(async (url) => {
      const href = String(url)
      if (href.includes('catalog.gog.com')) {
        return { data: { products: [] } } as never
      }
      if (href.includes('storesearch')) {
        return {
          data: { items: [{ type: 'app', name: 'Hades II', id: 1145350 }] }
        } as never
      }
      return { data: {} } as never
    })

    const extra = await getSideloadExtraInfo('Hades')
    expect(extra.about?.description).toBe('')
    expect(extra.reqs).toEqual([])
  })

  test('uses GOG details when the title is a unique GOG catalog match', async () => {
    jest.spyOn(axiosClient, 'get').mockImplementation(async (url) => {
      if (String(url).includes('catalog.gog.com')) {
        return {
          data: {
            products: [
              { id: '1207658924', title: 'Hades', productType: 'game' }
            ]
          }
        } as never
      }
      return { data: {} } as never
    })
    gog.getProductApi.mockResolvedValue({
      data: {
        description: {
          full: '<p>GOG Hades description.</p>',
          lead: 'GOG lead'
        },
        links: { product_card: 'https://www.gog.com/game/hades' }
      }
    })
    gog.getGamesData.mockResolvedValue({
      _embedded: {
        product: { genres: [{ name: 'Action' }] },
        tags: []
      }
    })
    gog.createReqsArray.mockResolvedValue([
      { title: 'OS', minimum: 'Windows 7', recommended: '' }
    ])

    const extra = await getSideloadExtraInfo('Hades')
    expect(extra.about?.description).toContain('GOG Hades description')
    expect(extra.storeUrl).toBe('https://www.gog.com/game/hades')
    expect(extra.reqs[0].minimum).toBe('Windows 7')
  })

  test('does not cache Steam details when requirements are missing', async () => {
    const get = jest.spyOn(axiosClient, 'get')
    get.mockImplementation(async (url) => {
      const href = String(url)
      if (href.includes('catalog.gog.com')) {
        return { data: { products: [] } } as never
      }
      if (href.includes('storesearch')) {
        return {
          data: { items: [{ type: 'app', name: 'Hades', id: 1145360 }] }
        } as never
      }
      if (href.includes('appdetails')) {
        return {
          data: {
            '1145360': {
              success: true,
              data: {
                type: 'game',
                name: 'Hades',
                about_the_game: 'Hades is a dungeon crawler.',
                pc_requirements: {}
              }
            }
          }
        } as never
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

  test('matches an edition title to the base Steam game', async () => {
    jest.spyOn(axiosClient, 'get').mockImplementation(async (url, config) => {
      const href = String(url)
      const term = (config as { params?: { term?: string } })?.params?.term
      if (href.includes('catalog.gog.com')) {
        return { data: { products: [] } } as never
      }
      if (
        href.includes('storesearch') &&
        term === 'Hades Game of the Year Edition'
      ) {
        return { data: { items: [] } } as never
      }
      if (href.includes('storesearch')) {
        return {
          data: { items: [{ type: 'app', name: 'Hades', id: 1145360 }] }
        } as never
      }
      if (href.includes('appdetails')) {
        return {
          data: steamGame(
            '1145360',
            'Hades',
            'Hades is a rogue-like dungeon crawler.'
          )
        } as never
      }
      return { data: {} } as never
    })

    const extra = await getSideloadExtraInfo('Hades Game of the Year Edition')
    expect(extra.about?.description).toContain('rogue-like dungeon crawler')
  })
})
