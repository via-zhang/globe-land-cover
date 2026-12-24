import { COVER_GROUPS } from '../lib/cover'
import type { Filters, Meta } from '../lib/types'
import CoverKey from './CoverKey'
import { Popover } from './ui'

interface Props {
  meta: Meta
  filters: Filters
  onChange: (next: Partial<Filters>) => void
}

export default function CoverFilter({ meta, filters, onChange }: Props) {
  const { cover, includeUnclassified } = filters
  const active = cover.length > 0 || !includeUnclassified

  const summary = (() => {
    if (cover.length === 0) return includeUnclassified ? 'All types' : 'Classified only'
    if (cover.length > 1) return `${cover.length} types`
    return COVER_GROUPS.find((group) => group.id === cover[0])?.label ?? '1 type'
  })()

  return (
    <Popover label="Land cover" summary={summary} active={active}>
      {() => (
        <>
          <CoverKey meta={meta} filters={filters} onChange={onChange} />
          <p className="mt-2 border-t border-line pt-2 text-sm text-ink-soft">
            A site can be classified as several types, so the counts overlap.
          </p>
          {active && (
            <button
              type="button"
              onClick={() => onChange({ cover: [], includeUnclassified: true })}
              className="btn mt-2 w-full"
            >
              Clear land cover
            </button>
          )}
        </>
      )}
    </Popover>
  )
}
