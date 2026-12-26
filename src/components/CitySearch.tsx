import { useState, useRef, useEffect } from 'react'
import type { City, CitySearchMode, Country, Trip } from '../types/atlas'
import { filterCitiesByQuery } from '../utils/mapData'
import { Icon } from './Icon'

interface CitySearchProps {
  cities: City[]
  countries: Country[]
  trips?: Trip[]
  mode?: CitySearchMode
  placeholder?: string
  onSelect: (c: City) => void
}

export function CitySearch({
  cities,
  countries,
  trips,
  mode = 'visited',
  placeholder,
  onSelect,
}: CitySearchProps) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [index, setIndex] = useState(0)
  const ref = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      const target = e.target as HTMLElement
      if (
        e.key === '/' &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        !['INPUT', 'TEXTAREA'].includes(target.tagName) &&
        !target.isContentEditable
      ) {
        e.preventDefault()
        input.current?.focus()
      }
    }
    document.addEventListener('keydown', shortcut)
    return () => document.removeEventListener('keydown', shortcut)
  }, [])

  const country = (c: City) => countries.find(x => x.code === c.countryCode)?.name ?? ''
  const matches = filterCitiesByQuery(cities, countries, query, { mode, trips })
  const isCatalog = mode === 'catalog'

  useEffect(() => {
    const close = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [])

  function select(c: City) {
    onSelect(c)
    setQuery('')
    setOpen(false)
  }

  return (
    <div className="search-wrap" ref={ref}>
      <div className="search-field">
        <Icon name="search" size={19} />
        <input
          ref={input}
          aria-label={isCatalog ? 'Search global city catalog' : 'Search visited cities'}
          placeholder={placeholder ?? (isCatalog ? 'Search any city...' : 'Search cities...')}
          value={query}
          onFocus={() => setOpen(true)}
          onChange={e => {
            setQuery(e.target.value)
            setIndex(0)
            setOpen(true)
          }}
          onKeyDown={e => {
            if (e.key === 'Escape') setOpen(false)
            if (e.key === 'ArrowDown') {
              e.preventDefault()
              setIndex(i => Math.min(i + 1, Math.max(matches.length - 1, 0)))
            }
            if (e.key === 'ArrowUp') {
              e.preventDefault()
              setIndex(i => Math.max(i - 1, 0))
            }
            if (e.key === 'Enter' && open && matches[index]) select(matches[index])
          }}
          aria-expanded={open}
        />
        <kbd className="search-hint">/</kbd>
      </div>
      {open && (
        <div className="search-results">
          <div className="dropdown-label">{isCatalog ? 'City catalog' : 'Visited cities'}</div>
          {matches.length ? (
            matches.map((c, i) => (
              <button
                key={c.id}
                className={i === index ? 'chosen' : ''}
                onClick={() => select(c)}
              >
                <Icon name="pin" size={16} />
                <span>
                  {c.name} <small>{country(c)}</small>
                </span>
              </button>
            ))
          ) : (
            <p>{isCatalog ? 'No matching cities found.' : 'No visited cities found.'}</p>
          )}
        </div>
      )}
    </div>
  )
}
