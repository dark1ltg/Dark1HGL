import CacheStore from 'backend/cache'
import type { ExtraInfo } from 'common/types'

export const sideloadExtraInfoStore = new CacheStore<ExtraInfo>(
  'sideload_extrainfo',
  null,
  {
    invalidateCheck: (data) => Boolean(data.about?.description)
  }
)

const currentKeyPattern = /^.+:(steam|gog):.+$/
let purgedLegacyKeys = false

/** Drop unused title-keyed cache rows; lookups only use appName:store:id. */
export function purgeLegacySideloadExtraInfoKeys() {
  if (purgedLegacyKeys) return
  purgedLegacyKeys = true
  sideloadExtraInfoStore.deleteMatching((key) => !currentKeyPattern.test(key))
}
