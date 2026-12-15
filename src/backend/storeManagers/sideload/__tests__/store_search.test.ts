import { axiosClient } from 'backend/utils'
import { searchSideloadStores, titleMatchesQuery } from '../store_search'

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

const steamTypes: Record<string, string> = {
  '489830': 'game',
  '611670': 'game',
  '365720': 'mod',
  '1240360': 'music',
  '1746860': 'dlc'
}

describe('searchSideloadStores', () => {
  beforeEach(() => {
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
        return {
          data: {
            [id]: {
              success: true,
              data: { type: steamTypes[id] || 'game', name: id }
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
})

describe('titleMatchesQuery', () => {
  test('matches editions and rejects unrelated catalog titles', () => {
    expect(
      titleMatchesQuery(
        'Skyrim',
        'The Elder Scrolls V: Skyrim Special Edition'
      )
    ).toBe(true)
    expect(titleMatchesQuery("Baldur's Gate 3", 'Baldurs Gate 3')).toBe(true)
    expect(titleMatchesQuery('Dark Souls III', 'DARK SOULS III')).toBe(true)
    expect(titleMatchesQuery('Dark Souls III', 'Darksiders III')).toBe(false)
    expect(titleMatchesQuery('Portal 2', 'Total War: SHOGUN 2')).toBe(false)
    expect(titleMatchesQuery('Half-Life', 'PRISON OF HUSKS')).toBe(false)
  })
})
