import { axiosClient } from 'backend/utils'
import {
  filterWeakTitleMatches,
  searchSideloadStores,
  titleMatchesQuery,
  titleMatchScore
} from '../store_search'
import { clearSteamAppDetailsCache } from '../extra_info'

jest.mock('backend/logger')
jest.mock('backend/storeManagers', () => ({
  libraryManagerMap: {
    gog: {
      getProductApi: jest.fn(),
      getGamesData: jest.fn(),
      createReqsArray: jest.fn()
    }
  }
}))

const steamTypes: Record<string, { type: string; genres?: string[] }> = {
  '489830': { type: 'game', genres: ['RPG'] },
  '611670': { type: 'game', genres: ['RPG'] },
  '365720': { type: 'mod' },
  '1240360': { type: 'music' },
  '1746860': { type: 'dlc' },
  '1946180': { type: 'game', genres: ['Game Development'] },
  '2684660': { type: 'game', genres: ['Game Development'] }
}

describe('searchSideloadStores', () => {
  beforeEach(() => {
    clearSteamAppDetailsCache()
    jest.spyOn(axiosClient, 'get').mockReset()
  })

  test('keeps close Steam and GOG games and drops unrelated or non-game hits', async () => {
    jest.spyOn(axiosClient, 'get').mockImplementation(async (url, config) => {
      const href = String(url)
      if (href.includes('catalog.gog.com')) {
        const query = String(
          (config as { params?: { query?: string } })?.params?.query || ''
        )
        if (query.includes('Dark Souls')) {
          return {
            data: {
              products: [
                {
                  id: '9',
                  title: 'Darksiders III',
                  productType: 'game',
                  coverVertical: 'https://example.test/darksiders.jpg'
                },
                {
                  id: '8',
                  title: 'True Fear: Forsaken Souls Part 3',
                  productType: 'game',
                  coverVertical: ''
                }
              ]
            }
          } as never
        }
        return {
          data: {
            products: [
              {
                id: '1',
                title: 'The Elder Scrolls V: Skyrim Special Edition',
                productType: 'game',
                coverVertical: 'https://example.test/gog.jpg'
              },
              {
                id: '2',
                title: 'Skyrim soundtrack',
                productType: 'dlc',
                coverVertical: ''
              },
              {
                id: '1801825368',
                title: 'The Elder Scrolls V: Skyrim Anniversary Edition',
                productType: 'pack',
                coverVertical: ''
              },
              {
                id: '2100574330',
                title: "Baldur's Gate 3 Toolkit",
                productType: 'pack',
                coverVertical: ''
              },
              {
                id: '3',
                title: 'Heroes of Spyria',
                productType: 'game',
                coverVertical: ''
              }
            ]
          }
        } as never
      }
      if (href.includes('appdetails')) {
        const id = String(
          (config as { params?: { appids?: string } })?.params?.appids || ''
        )
        const meta = steamTypes[id] || { type: 'game', genres: ['Action'] }
        return {
          data: {
            [id]: {
              success: true,
              data: {
                type: meta.type,
                name: id,
                genres: (meta.genres || []).map((description) => ({
                  description
                }))
              }
            }
          }
        } as never
      }
      const term = String(
        (config as { params?: { term?: string } })?.params?.term || ''
      )
      if (term.includes('Dark Souls')) {
        return {
          data: {
            items: [
              {
                type: 'app',
                id: 489830,
                name: 'DARK SOULS III',
                tiny_image: 'https://example.test/ds.jpg'
              }
            ]
          }
        } as never
      }
      return {
        data: {
          items: [
            {
              type: 'app',
              id: 489830,
              name: 'The Elder Scrolls V: Skyrim Special Edition',
              tiny_image: 'https://example.test/steam.jpg'
            },
            {
              type: 'app',
              id: 611670,
              name: 'The Elder Scrolls V: Skyrim VR',
              tiny_image: 'https://example.test/vr.jpg'
            },
            {
              type: 'app',
              id: 365720,
              name: 'Skyrim Script Extender (SKSE)',
              tiny_image: ''
            },
            {
              type: 'app',
              id: 1240360,
              name: 'The Elder Scrolls V: Skyrim Soundtrack',
              tiny_image: ''
            },
            {
              type: 'app',
              id: 1746860,
              name: 'The Elder Scrolls V: Skyrim Anniversary Upgrade',
              tiny_image: ''
            },
            {
              type: 'app',
              id: 1946180,
              name: 'Skyrim Special Edition: Creation Kit',
              tiny_image: ''
            },
            {
              type: 'app',
              id: 2684660,
              name: 'The Witcher 3 REDkit',
              tiny_image: ''
            }
          ]
        }
      } as never
    })

    await expect(searchSideloadStores('Skyrim')).resolves.toEqual([
      {
        store: 'gog',
        id: '1',
        title: 'The Elder Scrolls V: Skyrim Special Edition',
        image: 'https://example.test/gog.jpg'
      },
      {
        store: 'steam',
        id: '489830',
        title: 'The Elder Scrolls V: Skyrim Special Edition',
        image: 'https://example.test/steam.jpg'
      },
      {
        store: 'steam',
        id: '611670',
        title: 'The Elder Scrolls V: Skyrim VR',
        image: 'https://example.test/vr.jpg'
      }
    ])

    await expect(searchSideloadStores('Dark Souls III')).resolves.toEqual([
      {
        store: 'steam',
        id: '489830',
        title: 'DARK SOULS III',
        image: 'https://example.test/ds.jpg'
      }
    ])
  })

  test('caches Steam appdetails across search hits with the same id', async () => {
    const get = jest
      .spyOn(axiosClient, 'get')
      .mockImplementation(async (url) => {
        const href = String(url)
        if (href.includes('catalog.gog.com')) {
          return { data: { products: [] } } as never
        }
        if (href.includes('appdetails')) {
          return {
            data: {
              '400': {
                success: true,
                data: {
                  type: 'game',
                  name: 'Portal',
                  genres: [{ description: 'Action' }]
                }
              }
            }
          } as never
        }
        return {
          data: {
            items: [
              {
                type: 'app',
                id: 400,
                name: 'Portal',
                tiny_image: ''
              }
            ]
          }
        } as never
      })

    await searchSideloadStores('Portal')
    await searchSideloadStores('Portal')
    const appdetailsCalls = get.mock.calls.filter((call) =>
      String(call[0]).includes('appdetails')
    )
    expect(appdetailsCalls).toHaveLength(1)
  })
})

describe('titleMatchesQuery', () => {
  test('matches editions and rejects unrelated catalog titles', () => {
    expect(
      titleMatchesQuery('Skyrim', 'The Elder Scrolls V: Skyrim Special Edition')
    ).toBe(true)
    expect(titleMatchesQuery("Baldur's Gate 3", 'Baldurs Gate 3')).toBe(true)
    expect(titleMatchesQuery('Dark Souls III', 'DARK SOULS III')).toBe(true)
    expect(titleMatchesQuery('Dark Souls III', 'Darksiders III')).toBe(false)
    expect(titleMatchesQuery('Portal 2', 'Total War: SHOGUN 2')).toBe(false)
    expect(titleMatchesQuery('Half-Life', 'PRISON OF HUSKS')).toBe(false)
  })

  test('drops weak short-title token matches', () => {
    expect(titleMatchScore('Portal', 'Portal')).toBe(100)
    expect(titleMatchScore('Portal', 'Portal 2')).toBe(90)
    expect(titleMatchScore('Portal', 'Portal Knights')).toBe(70)
    expect(titleMatchScore('Portal', 'Bridge Constructor Portal')).toBe(20)
    expect(titleMatchScore('Doom', 'Hand of Doom')).toBe(20)
    expect(
      titleMatchScore('Skyrim', 'The Elder Scrolls V: Skyrim Special Edition')
    ).toBe(60)

    const filtered = filterWeakTitleMatches('Portal', [
      { title: 'Portal' },
      { title: 'Portal 2' },
      { title: 'Portal Knights' },
      { title: 'Bridge Constructor Portal' }
    ])
    expect(filtered.map((hit) => hit.title)).toEqual(['Portal', 'Portal 2'])
  })
})
