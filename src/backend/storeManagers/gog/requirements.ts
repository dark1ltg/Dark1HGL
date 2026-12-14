import { Reqs } from 'common/types'

interface GogRequirementSet {
  type?: string
  description?: string
  requirements?: Array<{ name?: string; description?: string }>
}

export function reqsFromGogRequirementSets(sets: GogRequirementSet[]): Reqs[] {
  if (!sets.length) return []

  const minimum = sets.find((set) => set.type === 'minimum') || sets[0]
  const recommended =
    sets.find((set) => set.type === 'recommended') ||
    (sets.length > 1 ? sets[1] : null)

  const structured = (minimum.requirements || []).filter(
    (row) => row.name && row.description
  )
  if (structured.length) {
    return structured.map((row, index) => ({
      title: (row.name || '').replace(':', ''),
      minimum: row.description || '',
      recommended:
        recommended?.requirements?.[index]?.description ||
        recommended?.requirements?.find(
          (candidate) => candidate.name === row.name
        )?.description ||
        ''
    }))
  }

  return mergeRequirementDescriptions(
    minimum.description || '',
    recommended?.description || ''
  )
}

function mergeRequirementDescriptions(
  minimumText: string,
  recommendedText: string
): Reqs[] {
  const minimum = parseLabeledLines(minimumText)
  const recommended = parseLabeledLines(recommendedText)
  const titles = [...minimum.keys()]
  for (const title of recommended.keys()) {
    if (!minimum.has(title)) titles.push(title)
  }

  return titles
    .map((title) => ({
      title,
      minimum: minimum.get(title) || '',
      recommended: recommended.get(title) || ''
    }))
    .filter((row) => row.minimum || row.recommended)
}

function parseLabeledLines(text: string): Map<string, string> {
  const rows = new Map<string, string>()
  const cleaned = text.replace(/\r/g, '').trim()
  if (!cleaned) return rows

  for (const rawLine of cleaned.split('\n')) {
    const line = rawLine.trim()
    if (!line) continue
    const match = line.match(/^([^:]{1,40}):\s*(.+)$/)
    if (!match) continue
    const title = match[1].trim()
    const value = match[2].trim()
    if (title && value) rows.set(title, value)
  }

  if (!rows.size) {
    rows.set('Requirements', cleaned.replace(/\s+/g, ' '))
  }
  return rows
}
