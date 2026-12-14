import { reqsFromGogRequirementSets } from '../requirements'

describe('GOG requirement sets', () => {
  test('uses structured requirement rows when GOG provides them', () => {
    expect(
      reqsFromGogRequirementSets([
        {
          type: 'minimum',
          description: 'ignored',
          requirements: [
            { name: 'System:', description: 'Windows 7' },
            { name: 'Memory:', description: '4 GB' }
          ]
        },
        {
          type: 'recommended',
          description: 'ignored',
          requirements: [
            { name: 'System:', description: 'Windows 10' },
            { name: 'Memory:', description: '8 GB' }
          ]
        }
      ])
    ).toEqual([
      { title: 'System', minimum: 'Windows 7', recommended: 'Windows 10' },
      { title: 'Memory', minimum: '4 GB', recommended: '8 GB' }
    ])
  })

  test('parses labeled description blobs when requirement arrays are empty', () => {
    expect(
      reqsFromGogRequirementSets([
        {
          type: 'minimum',
          description:
            ' \nOS: 64-bit Windows 7\nProcessor: Intel Core i5\nMemory: 6 GB RAM\n',
          requirements: []
        },
        {
          type: 'recommended',
          description:
            ' \nOS: 64-bit Windows 7\nProcessor: Intel Core i7\nMemory: 8 GB RAM\n',
          requirements: []
        }
      ])
    ).toEqual([
      {
        title: 'OS',
        minimum: '64-bit Windows 7',
        recommended: '64-bit Windows 7'
      },
      {
        title: 'Processor',
        minimum: 'Intel Core i5',
        recommended: 'Intel Core i7'
      },
      { title: 'Memory', minimum: '6 GB RAM', recommended: '8 GB RAM' }
    ])
  })
})
