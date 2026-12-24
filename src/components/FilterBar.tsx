import { isActive } from '../lib/filters'
import type { Theme } from '../lib/theme'
import type { Country, Filters, Meta, ViewMode } from '../lib/types'
import CountryFilter from './CountryFilter'
import CoverFilter from './CoverFilter'
import DateFilter from './DateFilter'

interface Props {
  meta: Meta
  countries: Country[]
  calendar: Array<[number, number]>
  filters: Filters
  visible: number
  view: ViewMode
  /** False when the browser cannot draw the map, which leaves only the list. */
  mapAvailable: boolean
  onChange: (next: Partial<Filters>) => void
  onReset: () => void
  onViewChange: (view: ViewMode) => void
  theme: Theme
  onThemeToggle: () => void
}

export default function FilterBar({
  meta,
  countries,
  calendar,
  filters,
  visible,
  view,
  mapAvailable,
  onChange,
  onReset,
  onViewChange,
  theme,
  onThemeToggle,
}: Props) {
  const active = isActive(filters)

  return (
    <header className="relative z-20 flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-ink bg-sheet pt-[max(0.625rem,env(safe-area-inset-top))] pr-[max(0.75rem,env(safe-area-inset-right))] pb-2.5 pl-[max(0.75rem,env(safe-area-inset-left))]">
      <h1 className="text-lg leading-none font-bold sm:text-xl">GLOBE Land Cover</h1>

      <div className="order-last grid w-full grid-cols-2 gap-2 sm:flex sm:flex-wrap xl:order-none xl:w-auto">
        <DateFilter meta={meta} filters={filters} onChange={onChange} calendar={calendar} />
        <CountryFilter countries={countries} filters={filters} onChange={onChange} />
        <CoverFilter meta={meta} filters={filters} onChange={onChange} />
        <button
          type="button"
          onClick={() => onChange({ photosOnly: !filters.photosOnly })}
          aria-pressed={filters.photosOnly}
          className="btn"
        >
          Has photos
        </button>
      </div>

      <div className="ml-auto flex items-center gap-2">
        <p className="mr-1 text-sm text-ink-soft" role="status">
          <span className="font-semibold text-ink">{visible.toLocaleString()}</span>
          {active ? ` of ${meta.total.toLocaleString()}` : ''}
          <span className="max-sm:sr-only"> observations</span>
        </p>
        {active && (
          <button type="button" onClick={onReset} className="btn">
            Clear
          </button>
        )}
        {mapAvailable && (
          <button
            type="button"
            onClick={() => onViewChange(view === 'map' ? 'list' : 'map')}
            className="btn"
          >
            {view === 'map' ? 'List' : 'Map'}
          </button>
        )}
        <button
          type="button"
          onClick={onThemeToggle}
          aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
          className="btn w-9 px-0 pointer-coarse:w-11"
        >
          <svg
            viewBox="0 0 24 24"
            className="h-5 w-5"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden
          >
            {theme === 'dark' ? (
              <>
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1" />
              </>
            ) : (
              <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z" />
            )}
          </svg>
        </button>
      </div>
    </header>
  )
}
