import { axiosClient } from 'backend/utils'
import { libraryManagerMap } from 'backend/storeManagers'
import { getSideloadExtraInfo } from '../extra_info'

jest.mock('backend/logger')
jest.mock('backend/cache', () => {
  return class CacheStore {
    private data = new Map<string, unknown>()
    get(key: string) {
      return this.data.get(key)
    }
    set(key: string, value: unknown) {
      this.data.set(key, value)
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
    jest.spyOn(axiosClient, 'get').mockReset()
    gog.getProductApi.mockReset()
    gog.getGamesData.mockReset()
    gog.createReqsArray.mockReset()
  })

  test('fills wiki requirements and a Wikipedia description for a non-GOG title', async () => {
    jest.spyOn(axiosClient, 'get').mockImplementation(async (url, config) => {
      const href = String(url)
      const action = (config as { params?: { action?: string } } | undefined)
        ?.params?.action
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
      const action = (config as { params?: { action?: string } } | undefined)
        ?.params?.action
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
})
