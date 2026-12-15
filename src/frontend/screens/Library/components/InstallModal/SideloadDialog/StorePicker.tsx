import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faSearch, faSpinner } from '@fortawesome/free-solid-svg-icons'
import { SideloadStoreDetails, SideloadStoreHit } from 'common/types'
import CachedImage from 'frontend/components/UI/CachedImage'

interface Props {
  title: string
  selectedLabel: string
  onSelect: (details: SideloadStoreDetails, hit: SideloadStoreHit) => void
  onClear: () => void
}

export default function StorePicker({
  title,
  selectedLabel,
  onSelect,
  onClear
}: Props) {
  const { t } = useTranslation('gamepage')
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [hits, setHits] = useState<SideloadStoreHit[]>([])
  const [error, setError] = useState('')
  const searchId = useRef(0)

  async function search(queryTitle = title) {
    const query = queryTitle.trim()
    const id = ++searchId.current
    if (!query) {
      setHits([])
      setLoading(false)
      setError(t('sideload.store.need-title', 'Enter a title to search.'))
      return
    }
    setLoading(true)
    setError('')
    try {
      const results = await window.api.searchSideloadStores(query)
      if (id !== searchId.current) return
      setHits(results)
      if (!results.length) {
        setError(t('sideload.store.none', 'No Steam or GOG games found.'))
      }
    } catch (err) {
      if (id !== searchId.current) return
      window.api.logError(`${err}`)
      setError(t('sideload.store.failed', 'Store search failed.'))
    } finally {
      if (id === searchId.current) setLoading(false)
    }
  }

  useEffect(() => {
    if (!open) return
    const timer = window.setTimeout(() => {
      void search(title)
    }, 300)
    return () => window.clearTimeout(timer)
  }, [open, title])

  async function choose(hit: SideloadStoreHit) {
    setLoading(true)
    setError('')
    try {
      const details = await window.api.getSideloadStoreDetails({
        store: hit.store,
        id: hit.id
      })
      if (!details) {
        setError(
          t('sideload.store.details-failed', 'Could not load that game.')
        )
        return
      }
      onSelect(details, hit)
    } catch (err) {
      window.api.logError(`${err}`)
      setError(t('sideload.store.details-failed', 'Could not load that game.'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <details
      className="advancedFields storePicker"
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>{t('sideload.store.summary', 'Store details')}</summary>
      <p className="storePickerHelp">
        {t(
          'sideload.store.help',
          'Search Steam and GOG with the title above, then choose the game. The chosen game supplies the description, images, and system requirements.'
        )}
      </p>
      <button
        type="button"
        className="button is-secondary"
        onClick={() => void search()}
        disabled={loading}
      >
        <FontAwesomeIcon icon={faSearch} />{' '}
        {t('sideload.store.search', 'Search stores')}
      </button>
      {selectedLabel && (
        <p className="storePickerSelected">
          {selectedLabel}{' '}
          <button type="button" className="button is-text" onClick={onClear}>
            {t('sideload.store.clear', 'Clear')}
          </button>
        </p>
      )}
      {loading && (
        <div className="storePickerLoading">
          <FontAwesomeIcon icon={faSpinner} spin />
        </div>
      )}
      {error && <p className="storePickerError">{error}</p>}
      {!loading && hits.length > 0 && (
        <ul className="storePickerResults">
          {hits.map((hit) => (
            <li key={`${hit.store}:${hit.id}`}>
              <button type="button" onClick={() => void choose(hit)}>
                {hit.image ? <CachedImage src={hit.image} /> : null}
                <span>
                  <strong>{hit.store === 'gog' ? 'GOG' : 'Steam'}</strong>
                  {hit.title}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </details>
  )
}
