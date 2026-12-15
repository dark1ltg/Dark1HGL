import { axiosClient } from 'backend/utils'
import {
  clearSteamAppDetailsCache,
  extraInfoFromSteam,
  gogRequirementsPlatform,
  isSteamPlayableGame,
  parseSteamReleaseDate
} from '../extra_info'

jest.mock('backend/logger')
jest.mock('backend/constants/environment', () => ({
  isLinux: true,
  isMac: false,
  isWindows: false
}))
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
    clearSteamAppDetailsCache()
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
            genres: [{ description: 'Action' }],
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

  test('rejects Steam tools typed as game', () => {
    expect(
      isSteamPlayableGame({
        type: 'game',
        name: 'Skyrim Special Edition: Creation Kit',
        genres: [{ description: 'Game Development' }]
      })
    ).toBe(false)
    expect(
      isSteamPlayableGame({
        type: 'game',
        name: 'The Witcher 3 REDkit',
        genres: [{ description: 'Game Development' }]
      })
    ).toBe(false)
    expect(
      isSteamPlayableGame({
        type: 'game',
        name: 'Portal',
        genres: [{ description: 'Action' }]
      })
    ).toBe(true)
  })
})

describe('parseSteamReleaseDate', () => {
  test('parses day-first Steam dates and hides vague strings', () => {
    expect(parseSteamReleaseDate('27 Oct, 2016')).toBe('Oct 27, 2016')
    expect(parseSteamReleaseDate('Sep 17, 2020')).toBe('Sep 17, 2020')
    expect(parseSteamReleaseDate('Coming soon')).toBeNull()
    expect(parseSteamReleaseDate('Q4 2024')).toBeNull()
  })
})

describe('gogRequirementsPlatform', () => {
  test('uses Linux reqs for native Linux installs and Windows otherwise on Linux hosts', () => {
    expect(gogRequirementsPlatform('linux')).toBe('linux')
    expect(gogRequirementsPlatform('Windows')).toBe('windows')
    expect(gogRequirementsPlatform(undefined)).toBe('windows')
  })
})
