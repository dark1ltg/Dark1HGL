import { axiosClient } from 'backend/utils'
import { searchSideloadStores } from '../store_search'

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

describe('searchSideloadStores', () => {
  beforeEach(() => {
    jest.spyOn(axiosClient, 'get').mockReset()
  })

  test('returns GOG and Steam hits for the typed title', async () => {
    jest.spyOn(axiosClient, 'get').mockImplementation(async (url) => {
      const href = String(url)
      if (href.includes('catalog.gog.com')) {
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
  })
})
