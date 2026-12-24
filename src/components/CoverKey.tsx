import { COVER_GROUPS, UNCLASSIFIED_COLOR } from '../lib/cover'
import type { Filters, Meta } from '../lib/types'

interface Props {
  meta: Meta
  filters: Filters
  onChange: (next: Partial<Filters>) => void
}

/** The map key. Each row is also the filter for its class. */
export default function CoverKey({ meta, filters, onChange }: Props) {
  const { cover, includeUnclassified } = filters

  const toggle = (id: number) => {
    const next = cover.includes(id) ? cover.filter((value) => value !== id) : [...cover, id]
    // Picking the first class means "show me just this"; dropping the last
    // one returns to everything.
    if (cover.length === 0) onChange({ cover: next, includeUnclassified: false })
    else if (next.length === 0) onChange({ cover: next, includeUnclassified: true })
    else onChange({ cover: next })
  }

  const row = 'flex min-h-8 w-full items-center gap-2.5 px-2 text-left text-sm hover:bg-wash pointer-coarse:min-h-11'

  return (
    <ul>
      {COVER_GROUPS.map((group) => {
        const picked = cover.includes(group.id)
        return (
          <li key={group.id}>
            <button
              type="button"
              onClick={() => toggle(group.id)}
              aria-pressed={picked}
              className={`${row} ${picked ? 'bg-wash font-semibold' : ''}`}
            >
              <span className="swatch" style={{ background: group.color }} aria-hidden />
              <span>{group.label}</span>
              <span className="ml-auto pl-3 font-normal text-ink-soft">
                {(meta.coverCounts[String(group.id)] ?? 0).toLocaleString()}
              </span>
            </button>
          </li>
        )
      })}
      <li className="mt-1 border-t border-line pt-1">
        <label className={`${row} cursor-pointer`}>
          <span
            className="swatch bg-sheet"
            style={{ borderColor: UNCLASSIFIED_COLOR, borderWidth: 2 }}
            aria-hidden
          />
          <span>Unclassified</span>
          <span className="ml-auto pl-3 text-ink-soft">{meta.unclassified.toLocaleString()}</span>
          <input
            type="checkbox"
            checked={includeUnclassified}
            onChange={(event) => onChange({ includeUnclassified: event.target.checked })}
            aria-label="Show unclassified observations"
            className="h-4 w-4 accent-ink"
          />
        </label>
      </li>
    </ul>
  )
}
