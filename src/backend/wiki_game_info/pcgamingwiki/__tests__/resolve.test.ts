import { axiosClient } from 'backend/utils'
import { resolvePCGamingWikiPage } from '../resolve'

jest.mock('backend/logger')

const wikiPage = '{{Introduction\n|introduction = Wiki text.\n}}\n'

function missingTitle() {
  return { data: { query: { pages: { '-1': { missing: '' } } } } }
}

describe('resolvePCGamingWikiPage', () => {
  beforeEach(() => {
    jest.spyOn(axiosClient, 'get').mockReset()
  })

  test('matches DragonSword Awakening to the colon wiki page', async () => {
    jest.spyOn(axiosClient, 'get').mockImplementation(async (_url, config) => {
      const params = (
        config as {
          params?: {
            action?: string
            titles?: string
            list?: string
            pageid?: string
          }
        }
      )?.params
      if (params?.titles && !params.titles.includes('|')) {
        return missingTitle() as never
      }
      if (params?.list === 'search') {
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
      if (params?.titles?.includes('|')) {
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
      if (params?.action === 'parse') {
        return {
          data: {
            parse: {
              title: 'DragonSword: Awakening',
              wikitext: { '*': wikiPage }
            }
          }
        } as never
      }
      return { data: {} } as never
    })

    const resolved = await resolvePCGamingWikiPage('DragonSword Awakening')
    expect(resolved?.pageid).toBe('217473')
    expect(resolved?.pageTitle).toBe('DragonSword: Awakening')
  })

  test('collapses a redirect and its target into one search result', async () => {
    jest.spyOn(axiosClient, 'get').mockImplementation(async (_url, config) => {
      const params = (
        config as {
          params?: {
            action?: string
            titles?: string
            list?: string
          }
        }
      )?.params
      if (params?.titles && !String(params.titles).includes('|')) {
        return missingTitle() as never
      }
      if (params?.list === 'search') {
        return {
          data: {
            query: {
              search: [
                { pageid: 2, title: 'Witcher 3: Wild Hunt' },
                { pageid: 1, title: 'The Witcher 3: Wild Hunt' }
              ]
            }
          }
        } as never
      }
      if (String(params?.titles || '').includes('|')) {
        return {
          data: {
            query: {
              redirects: [
                {
                  from: 'Witcher 3: Wild Hunt',
                  to: 'The Witcher 3: Wild Hunt'
                }
              ],
              pages: {
                '1': { pageid: 1, title: 'The Witcher 3: Wild Hunt' }
              }
            }
          }
        } as never
      }
      if (params?.action === 'parse') {
        return {
          data: {
            parse: {
              title: 'The Witcher 3: Wild Hunt',
              wikitext: { '*': wikiPage }
            }
          }
        } as never
      }
      return { data: {} } as never
    })

    const resolved = await resolvePCGamingWikiPage('The Witcher 3 Wild Hunt')
    expect(resolved?.pageid).toBe('1')
  })

  test('accepts a unique subtitle prefix', async () => {
    jest.spyOn(axiosClient, 'get').mockImplementation(async (_url, config) => {
      const params = (
        config as {
          params?: { action?: string; titles?: string; list?: string }
        }
      )?.params
      if (
        params?.titles &&
        !String(params.titles).includes('|') &&
        params.titles !== 'Venus Vacation PRISM - DEAD OR ALIVE Xtreme'
      ) {
        return missingTitle() as never
      }
      if (params?.list === 'search') {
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
      if (params?.titles) {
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
      if (params?.action === 'parse') {
        return {
          data: {
            parse: {
              title: 'Venus Vacation PRISM - DEAD OR ALIVE Xtreme',
              wikitext: { '*': wikiPage }
            }
          }
        } as never
      }
      return { data: {} } as never
    })

    const resolved = await resolvePCGamingWikiPage(
      'Venus Vacation Prism Dead or Alive'
    )
    expect(resolved?.pageid).toBe('44')
  })

  test('keeps Hades when a redirect and Hades II are also in search', async () => {
    jest.spyOn(axiosClient, 'get').mockImplementation(async (_url, config) => {
      const params = (
        config as {
          params?: { action?: string; titles?: string; list?: string }
        }
      )?.params
      if (params?.titles && !String(params.titles).includes('|')) {
        return missingTitle() as never
      }
      if (params?.list === 'search') {
        return {
          data: {
            query: {
              search: [
                { pageid: 137486, title: 'Hades - Battle Out of Hell' },
                { pageid: 196758, title: 'Hades 2' },
                { pageid: 97263, title: 'Hades Challenge' },
                { pageid: 124390, title: "Hades' Star" },
                { pageid: 91106, title: 'The Road to Hades' },
                { pageid: 183626, title: 'Hades II' },
                { pageid: 137191, title: 'Hades' }
              ]
            }
          }
        } as never
      }
      if (params?.titles) {
        return {
          data: {
            query: {
              redirects: [
                { from: 'Hades - Battle Out of Hell', to: 'Hades' },
                { from: 'Hades 2', to: 'Hades II' }
              ],
              pages: {
                '137191': { pageid: 137191, title: 'Hades' },
                '183626': { pageid: 183626, title: 'Hades II' },
                '97263': { pageid: 97263, title: 'Hades Challenge' },
                '124390': { pageid: 124390, title: "Hades' Star" },
                '91106': { pageid: 91106, title: 'The Road to Hades' }
              }
            }
          }
        } as never
      }
      if (params?.action === 'parse') {
        return {
          data: {
            parse: { title: 'Hades', wikitext: { '*': wikiPage } }
          }
        } as never
      }
      return { data: {} } as never
    })

    const resolved = await resolvePCGamingWikiPage('Hades')
    expect(resolved?.pageid).toBe('137191')
    expect(resolved?.pageTitle).toBe('Hades')
  })

  test('does not match Hades to Hades II', async () => {
    jest.spyOn(axiosClient, 'get').mockImplementation(async (_url, config) => {
      const params = (
        config as {
          params?: { action?: string; titles?: string; list?: string }
        }
      )?.params
      if (params?.titles && params.titles !== 'Hades II') {
        return missingTitle() as never
      }
      if (params?.list === 'search') {
        return {
          data: {
            query: {
              search: [{ pageid: 2, title: 'Hades II' }]
            }
          }
        } as never
      }
      if (params?.titles) {
        return {
          data: {
            query: {
              pages: { '2': { pageid: 2, title: 'Hades II' } }
            }
          }
        } as never
      }
      return { data: {} } as never
    })

    await expect(resolvePCGamingWikiPage('Hades')).resolves.toBeNull()
  })

  test('leaves details unmatched when two different games still fit', async () => {
    jest.spyOn(axiosClient, 'get').mockImplementation(async (_url, config) => {
      const params = (
        config as {
          params?: { action?: string; titles?: string; list?: string }
        }
      )?.params
      if (
        params?.titles &&
        !String(params.titles).includes('|') &&
        params.titles !== 'Example Game Alpha' &&
        params.titles !== 'Example Game Beta'
      ) {
        return missingTitle() as never
      }
      if (params?.list === 'search') {
        return {
          data: {
            query: {
              search: [
                { pageid: 1, title: 'Example Game Alpha' },
                { pageid: 2, title: 'Example Game Beta' }
              ]
            }
          }
        } as never
      }
      if (params?.titles) {
        return {
          data: {
            query: {
              pages: {
                '1': { pageid: 1, title: 'Example Game Alpha' },
                '2': { pageid: 2, title: 'Example Game Beta' }
              }
            }
          }
        } as never
      }
      return { data: {} } as never
    })

    await expect(resolvePCGamingWikiPage('Example Game')).resolves.toBeNull()
  })

  test('does not match Dead or Alive to the Xtreme Venus Vacation game', async () => {
    jest.spyOn(axiosClient, 'get').mockImplementation(async (_url, config) => {
      const params = (
        config as {
          params?: { action?: string; titles?: string; list?: string }
        }
      )?.params
      if (params?.titles && !String(params.titles).includes('|')) {
        return missingTitle() as never
      }
      if (params?.list === 'search') {
        return {
          data: {
            query: {
              search: [
                { pageid: 97387, title: 'Dead or Alive 6' },
                {
                  pageid: 131566,
                  title: 'Dead or Alive Xtreme Venus Vacation'
                },
                { pageid: 21264, title: 'Dead or Alive 5 Last Round' }
              ]
            }
          }
        } as never
      }
      if (params?.titles) {
        return {
          data: {
            query: {
              pages: {
                '97387': { pageid: 97387, ns: 0, title: 'Dead or Alive 6' },
                '131566': {
                  pageid: 131566,
                  ns: 0,
                  title: 'Dead or Alive Xtreme Venus Vacation'
                },
                '21264': {
                  pageid: 21264,
                  ns: 0,
                  title: 'Dead or Alive 5 Last Round'
                }
              }
            }
          }
        } as never
      }
      return { data: {} } as never
    })

    await expect(resolvePCGamingWikiPage('Dead or Alive')).resolves.toBeNull()
  })

  test('does not match Venus Vacation when another Venus Vacation game also fits', async () => {
    jest.spyOn(axiosClient, 'get').mockImplementation(async (_url, config) => {
      const params = (
        config as {
          params?: { action?: string; titles?: string; list?: string }
        }
      )?.params
      if (params?.titles && !String(params.titles).includes('|')) {
        return missingTitle() as never
      }
      if (params?.list === 'search') {
        return {
          data: {
            query: {
              search: [
                {
                  pageid: 182702,
                  title: 'Dead or Alive Xtreme: Venus Vacation'
                },
                {
                  pageid: 203103,
                  title: 'Venus Vacation Prism: Dead or Alive Xtreme'
                },
                {
                  pageid: 131566,
                  title: 'Dead or Alive Xtreme Venus Vacation'
                }
              ]
            }
          }
        } as never
      }
      if (params?.titles) {
        return {
          data: {
            query: {
              redirects: [
                {
                  from: 'Dead or Alive Xtreme: Venus Vacation',
                  to: 'Dead or Alive Xtreme Venus Vacation'
                }
              ],
              pages: {
                '131566': {
                  pageid: 131566,
                  ns: 0,
                  title: 'Dead or Alive Xtreme Venus Vacation'
                },
                '203103': {
                  pageid: 203103,
                  ns: 0,
                  title: 'Venus Vacation Prism: Dead or Alive Xtreme'
                }
              }
            }
          }
        } as never
      }
      return { data: {} } as never
    })

    await expect(resolvePCGamingWikiPage('Venus Vacation')).resolves.toBeNull()
  })

  test('does not accept the Dragon Quest series page', async () => {
    jest.spyOn(axiosClient, 'get').mockImplementation(async (_url, config) => {
      const params = (
        config as {
          params?: { action?: string; titles?: string; list?: string }
        }
      )?.params
      if (params?.titles === 'Dragon Quest') {
        return {
          data: {
            query: {
              redirects: [{ from: 'Dragon Quest', to: 'Series:Dragon Quest' }],
              pages: {
                '36577': {
                  pageid: 36577,
                  ns: 402,
                  title: 'Series:Dragon Quest'
                }
              }
            }
          }
        } as never
      }
      if (params?.titles && !String(params.titles).includes('|')) {
        return missingTitle() as never
      }
      if (params?.list === 'search') {
        return {
          data: {
            query: {
              search: [
                { pageid: 59144, title: 'Dragon Quest' },
                { pageid: 29860, title: 'Dragon Quest Heroes' },
                { pageid: 192868, title: 'Dragon Quest Builders' }
              ]
            }
          }
        } as never
      }
      if (String(params?.titles || '').includes('|')) {
        return {
          data: {
            query: {
              redirects: [{ from: 'Dragon Quest', to: 'Series:Dragon Quest' }],
              pages: {
                '36577': {
                  pageid: 36577,
                  ns: 402,
                  title: 'Series:Dragon Quest'
                },
                '29860': {
                  pageid: 29860,
                  ns: 0,
                  title: 'Dragon Quest Heroes'
                },
                '192868': {
                  pageid: 192868,
                  ns: 0,
                  title: 'Dragon Quest Builders'
                }
              }
            }
          }
        } as never
      }
      if (params?.action === 'parse') {
        return {
          data: {
            parse: {
              title: 'Series:Dragon Quest',
              wikitext: { '*': '{{Seriesbox}}' }
            }
          }
        } as never
      }
      return { data: {} } as never
    })

    await expect(resolvePCGamingWikiPage('Dragon Quest')).resolves.toBeNull()
  })

  test('finds DragonSword: Awakening when the imported title has a space', async () => {
    jest.spyOn(axiosClient, 'get').mockImplementation(async (_url, config) => {
      const params = (
        config as {
          params?: {
            action?: string
            titles?: string
            list?: string
            srsearch?: string
          }
        }
      )?.params
      if (params?.titles && !String(params.titles).includes('|')) {
        return missingTitle() as never
      }
      if (
        params?.list === 'search' &&
        params.srsearch === 'Dragon Sword Awakening'
      ) {
        return { data: { query: { search: [] } } } as never
      }
      if (params?.list === 'search') {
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
      if (String(params?.titles || '').includes('|')) {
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
                  ns: 0,
                  title: 'DragonSword: Awakening'
                }
              }
            }
          }
        } as never
      }
      if (params?.action === 'parse') {
        return {
          data: {
            parse: {
              title: 'DragonSword: Awakening',
              wikitext: { '*': wikiPage }
            }
          }
        } as never
      }
      return { data: {} } as never
    })

    const resolved = await resolvePCGamingWikiPage('Dragon Sword Awakening')
    expect(resolved?.pageid).toBe('217473')
    expect(resolved?.pageTitle).toBe('DragonSword: Awakening')
  })
})
