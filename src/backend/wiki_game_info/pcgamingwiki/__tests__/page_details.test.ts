import {
  parsePCGamingWikiPageDetails,
  storeTitleCompatible,
  stripMarkup,
  titlesCompatibleForLookup,
  titlesMatch,
  titlesUniquePrefixMatch
} from '../page_details'

const hadesWikitext = `{{Infobox game
|developers = 
{{Infobox game/row/developer|Supergiant Games}}
|taxonomy = 
{{Infobox game/row/taxonomy/genres | ARPG, Hack and slash, Roguelike }}
|steam appid = 1145360
|gogcom id = 
|wikipedia = Hades (video game)
}}

{{Introduction
|introduction = 

|release history = 

|current state = 
}}

==System requirements==
{{System requirements
|OSfamily = Windows

|minOS = 7 SP1
|minCPU = 2.4 GHz Dual Core
|minRAM = 4 GB
|minHD = 15 GB
|minGPU = 
|minVRAM = 1 GB
|minOGL = 
|minDX = 10

|recOS = 
|recCPU = 3.0 GHz Dual Core
|recRAM = 8 GB
|recHD = 20 GB
|recGPU = 
|recVRAM = 2 GB
|notes = 
}}

{{System requirements
|OSfamily = OS X
|minOS = 10.13.6
|minCPU = 2.4 GHz Dual Core
|minRAM = 4 GB
|minHD = 15 GB
|minGPU = Intel HD Graphics 5000
|minGPU2 = Metal compatible

|recOS = 10.14
|recCPU = 3.0 GHz Quad Core
|recRAM = 8 GB
|recHD = 20 GB
|recGPU = Intel UHD Graphics 630
}}
`

describe('PCGamingWiki page details', () => {
  test('matches titles after punctuation differences', () => {
    expect(
      titlesMatch('The Witcher 3: Wild Hunt', 'The Witcher 3 Wild Hunt')
    ).toBe(true)
    expect(titlesMatch('Hades', 'Hades II')).toBe(false)
    expect(titlesMatch('DragonSword Awakening', 'DragonSword: Awakening')).toBe(
      true
    )
    expect(
      titlesMatch('DragonSword Awakening', 'DragonSword : Awakening')
    ).toBe(true)
    expect(
      titlesMatch('Dragon Sword Awakening', 'DragonSword: Awakening')
    ).toBe(true)
  })

  test('accepts edition suffixes and rejects sequel titles', () => {
    expect(storeTitleCompatible('Hades', 'Hades')).toBe(true)
    expect(
      storeTitleCompatible('Hades Game of the Year Edition', 'Hades')
    ).toBe(true)
    expect(storeTitleCompatible('Hades II', 'Hades')).toBe(false)
    expect(storeTitleCompatible('Portal 2', 'Portal')).toBe(false)
    expect(storeTitleCompatible('FTL: Faster Than Light', 'FTL')).toBe(false)
    expect(
      storeTitleCompatible('The Witcher 3: Wild Hunt', 'Witcher 3 Wild Hunt')
    ).toBe(true)
    expect(storeTitleCompatible('Portal Stories: Mel', 'Portal')).toBe(false)
    expect(
      titlesCompatibleForLookup('Hades', 'Hades Game of the Year Edition')
    ).toBe(true)
    expect(titlesCompatibleForLookup('Doom (1993)', 'Doom')).toBe(false)
  })

  test('accepts a unique subtitle prefix and rejects sequels', () => {
    expect(
      titlesUniquePrefixMatch(
        'Venus Vacation PRISM - DEAD OR ALIVE Xtreme',
        'Venus Vacation Prism Dead or Alive'
      )
    ).toBe(true)
    expect(titlesUniquePrefixMatch('Hades II', 'Hades')).toBe(false)
    expect(titlesUniquePrefixMatch('Portal 2', 'Portal')).toBe(false)
    expect(titlesUniquePrefixMatch('Hades', 'Hades')).toBe(true)
  })

  test('parses genres, ids, and Windows requirements from wiki text', () => {
    const details = parsePCGamingWikiPageDetails(hadesWikitext)
    expect(details.genres).toEqual(['ARPG', 'Hack and slash', 'Roguelike'])
    expect(details.developers).toEqual(['Supergiant Games'])
    expect(details.steamId).toBe('1145360')
    expect(details.gogId).toBe('')
    expect(details.wikipedia).toBe('Hades (video game)')
    expect(details.description).toBe('')
    expect(details.reqs).toEqual([
      { title: 'OS', minimum: '7 SP1', recommended: '' },
      {
        title: 'Processor',
        minimum: '2.4 GHz Dual Core',
        recommended: '3.0 GHz Dual Core'
      },
      { title: 'Memory', minimum: '4 GB', recommended: '8 GB' },
      {
        title: 'Graphics',
        minimum: '1 GB VRAM, DirectX 10',
        recommended: '2 GB VRAM'
      },
      { title: 'Storage', minimum: '15 GB', recommended: '20 GB' }
    ])
  })

  test('falls back to a non-empty requirements block when Windows specs are blank', () => {
    const details = parsePCGamingWikiPageDetails(`
{{System requirements
|OSfamily = Windows
|minOS =
|minCPU =
}}
{{System requirements
|OSfamily = Linux
|minOS = Ubuntu 20.04
|minCPU = Dual Core
|minRAM = 4 GB
|minHD = 10 GB
}}
`)
    expect(details.reqs).toEqual([
      { title: 'OS', minimum: 'Ubuntu 20.04', recommended: '' },
      { title: 'Processor', minimum: 'Dual Core', recommended: '' },
      { title: 'Memory', minimum: '4 GB', recommended: '' },
      { title: 'Storage', minimum: '10 GB', recommended: '' }
    ])
  })

  test('keeps a real wiki introduction and strips markup', () => {
    const details = parsePCGamingWikiPageDetails(
      `{{Introduction\n|introduction = '''Hades''' is a [[roguelike]] dungeon crawler.\n}}\n`
    )
    expect(details.description).toBe('Hades is a roguelike dungeon crawler.')
    expect(stripMarkup('<p>Hello&nbsp;<b>world</b></p>')).toBe('Hello world')
    expect(stripMarkup('It&#8217;s &#x2014; ready')).toBe('It’s — ready')
    expect(
      stripMarkup(
        '<h2>Battle</h2><p>Leave hell.</p><ul><li>One</li><li>Two</li></ul>'
      )
    ).toBe('Battle\n\nLeave hell.\n\nOne\n\nTwo')
    expect(stripMarkup('It&rsquo;s ready&mdash;now')).toBe('It’s ready—now')
  })

  test('keeps genres when the genre row contains a nested template', () => {
    const details = parsePCGamingWikiPageDetails(
      '{{Infobox game/row/taxonomy/genres | Action, {{sic|RPG}} }}'
    )
    expect(details.genres).toEqual(['Action'])
  })

  test('keeps a Windows requirements block that only lists VRAM', () => {
    const details = parsePCGamingWikiPageDetails(`
{{System requirements
|OSfamily = Windows
|minVRAM = 1 GB
|minDX = 11
}}
`)
    expect(details.reqs).toEqual([
      {
        title: 'Graphics',
        minimum: '1 GB VRAM, DirectX 11',
        recommended: ''
      }
    ])
  })
})
