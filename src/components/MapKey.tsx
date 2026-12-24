import type { Filters, Meta, Projection } from '../lib/types'
import CoverKey from './CoverKey'

interface Props {
  meta: Meta
  filters: Filters
  onChange: (next: Partial<Filters>) => void
  projection: Projection
  onProjectionChange: (projection: Projection) => void
  /** Phones start with the key folded so it does not cover the map. */
  defaultOpen: boolean
}

export default function MapKey({
  meta,
  filters,
  onChange,
  projection,
  onProjectionChange,
  defaultOpen,
}: Props) {
  return (
    <details
      open={defaultOpen}
      className="absolute top-2.5 left-[max(0.625rem,env(safe-area-inset-left))] z-10 max-h-[calc(100%-1.25rem)] overflow-y-auto rounded-[3px] border border-edge bg-sheet lg:top-auto lg:bottom-2.5"
    >
      <summary className="px-3 py-2 text-sm font-semibold pointer-coarse:py-3">Map key</summary>
      <div className="px-1 pb-1">
        <CoverKey meta={meta} filters={filters} onChange={onChange} />
        <button
          type="button"
          onClick={() => onProjectionChange(projection === 'globe' ? 'mercator' : 'globe')}
          className="btn m-1 mt-2"
        >
          {projection === 'globe' ? 'Show as flat map' : 'Show as globe'}
        </button>
      </div>
    </details>
  )
}
