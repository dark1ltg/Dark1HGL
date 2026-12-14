import CacheStore from 'backend/cache'
import type { ExtraInfo } from 'common/types'

export const sideloadExtraInfoStore = new CacheStore<ExtraInfo>(
  'sideload_extrainfo',
  60 * 24 * 30,
  {
    invalidateCheck: (data) =>
      Boolean(data.about?.description && data.reqs?.length)
  }
)
