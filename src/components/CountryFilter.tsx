import { useMemo, useState } from 'react'
import type { Country, Filters } from '../lib/types'
import { Popover } from './ui'

interface Props {
  countries: Country[]
  filters: Filters
  onChange: (next: Partial<Filters>) => void
}

export default function CountryFilter({ countries, filters, onChange }: Props) {
  const [query, setQuery] = useState('')

  const selected = countries.find((country) => country.code === filters.country) ?? null

  const matches = useMemo(() => {
    const needle = query.trim().toLowerCase()
    if (!needle) return countries
    return countries.filter(
      (country) =>
        country.name.toLowerCase().includes(needle) ||
        country.code.toLowerCase().includes(needle),
    )
  }, [countries, query])

  return (
    <Popover
      label="Country"
      summary={selected ? selected.name : 'Anywhere'}
      active={filters.country !== null}
    >
      {(close) => (
        <div>
          <input
            type="search"
            value={query}
            autoFocus
            onChange={(event) => setQuery(event.target.value)}
            placeholder={`Search ${countries.length} countries…`}
            aria-label="Search countries"
            className="min-h-11 w-full rounded-[3px] border border-edge bg-sheet px-3 text-base placeholder:text-ink-soft"
          />

          {filters.country && (
            <button
              type="button"
              onClick={() => {
                onChange({ country: null })
                close()
              }}
              className="btn mt-2 w-full"
            >
              Clear country
            </button>
          )}

          <ul className="mt-2 max-h-64 overflow-y-auto">
            {matches.map((country) => {
              const isSelected = country.code === filters.country
              return (
                <li key={country.code}>
                  <button
                    type="button"
                    onClick={() => {
                      onChange({ country: isSelected ? null : country.code })
                      close()
                    }}
                    aria-pressed={isSelected}
                    className={`flex min-h-8 w-full items-center gap-2 px-2 text-left text-sm hover:bg-wash pointer-coarse:min-h-11 ${
                      isSelected ? 'bg-wash font-semibold' : ''
                    }`}
                  >
                    <span className="truncate">{country.name}</span>
                    <span className="ml-auto shrink-0 text-ink-soft">
                      {country.count.toLocaleString()}
                    </span>
                  </button>
                </li>
              )
            })}
            {matches.length === 0 && (
              <li className="px-2 py-3 text-sm text-ink-soft">No country matches that search</li>
            )}
          </ul>

          <p className="mt-2 border-t border-line pt-2 text-sm text-ink-soft">
            This is the country the observer registered, so a few sites sit outside it.
          </p>
        </div>
      )}
    </Popover>
  )
}
