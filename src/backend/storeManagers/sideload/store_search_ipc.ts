import { addHandler } from 'backend/ipc'
import { getSideloadStoreDetails, searchSideloadStores } from './store_search'

addHandler('searchSideloadStores', async (_event, title) =>
  searchSideloadStores(title)
)

addHandler('getSideloadStoreDetails', async (_event, args) =>
  getSideloadStoreDetails(args.store, args.id)
)
