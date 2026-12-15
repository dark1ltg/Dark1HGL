import { axiosClient } from 'backend/utils'
import { extraInfoFromSteam } from '../extra_info'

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

describe('extraInfoFromSteam', () => {
  beforeEach(() => {
    jest.spyOn(axiosClient, 'get').mockReset()
  })

  test('loads description, genres, and labeled requirements for the chosen Steam game', async () => {
    jest.spyOn(axiosClient, 'get').mockResolvedValue({
      data: {
        '1145360': {
          success: true,
          data: {
            type: 'game',
            name: 'Hades',
            about_the_game: 'Hades is a rogue-like dungeon crawler.',
            short_description: 'Hades is a rogue-like dungeon crawler.',
            genres: [{ description: 'Action' }, { description: 'RPG' }],
            release_date: { date: 'Sep 17, 2020' },
            pc_requirements: {
              minimum:
                '<ul><li><strong>OS:</strong> Windows 10</li><li><strong>Hard Disk Space:</strong> 15 GB</li><li><strong>Video Card:</strong> GTX 660</li></ul>',
              recommended:
                '<ul><li><strong>Supported OS:</strong> Windows 11</li><li><strong>Storage:</strong> 20 GB</li><li><strong>Graphics:</strong> GTX 970</li></ul>'
            }
          }
        }
      }
    } as never)

    const extra = await extraInfoFromSteam('1145360')
    expect(extra?.about?.description).toContain('rogue-like dungeon crawler')
    expect(extra?.genres).toEqual(['Action', 'RPG'])
    expect(extra?.reqs).toEqual([
      { title: 'OS', minimum: 'Windows 10', recommended: 'Windows 11' },
      { title: 'Graphics', minimum: 'GTX 660', recommended: 'GTX 970' },
      { title: 'Storage', minimum: '15 GB', recommended: '20 GB' }
    ])
    expect(extra?.storeUrl).toBe('https://store.steampowered.com/app/1145360')
    expect(extra?.releaseDate).toBe('Sep 17, 2020')
  })

  test('keeps a prose Steam requirement block as one row', async () => {
    jest.spyOn(axiosClient, 'get').mockResolvedValue({
      data: {
        '400': {
          success: true,
          data: {
            type: 'game',
            name: 'Portal',
            about_the_game: 'Portal is a puzzle game.',
            pc_requirements: {
              minimum:
                'Minimum: 1.7 GHz Processor, 512MB RAM<br>Recommended: Pentium 4 processor'
            }
          }
        }
      }
    } as never)

    const extra = await extraInfoFromSteam('400')
    expect(extra?.reqs).toEqual([
      {
        title: 'Requirements',
        minimum: '1.7 GHz Processor, 512MB RAM',
        recommended: 'Pentium 4 processor'
      }
    ])
  })
})
