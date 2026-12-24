import { useEffect, useMemo, useState } from 'react'
import { COVER_GROUPS, UNCLASSIFIED_COLOR } from '../lib/cover'
import type { Bootstrap } from '../lib/data'
import { dayToDate } from '../lib/format'

const PAGE = 100

interface Props {
  data: Bootstrap
  /** Indices of the observations that pass the filters. */
  matching: number[]
  selectedFid: number | null
  onSelect: (fid: number) => void
}

/** The map's contents as text: for screen readers, and browsers without WebGL. */
export default function ObservationList({ data, matching, selectedFid, onSelect }: Props) {
  const { points, countries, meta } = data
  const [shown, setShown] = useState(PAGE)

  const newest = useMemo(
    () => [...matching].sort((a, b) => points.d[b] - points.d[a]),
    [matching, points],
  )
  useEffect(() => setShown(PAGE), [matching])

  if (newest.length === 0) {
    return <p className="p-6 text-ink-soft">No observations match these filters.</p>
  }

  return (
    <div className="h-full overflow-y-auto bg-sheet pb-[env(safe-area-inset-bottom)]">
      <h2 className="px-4 pt-4 pb-2 text-lg font-semibold">Newest observations first</h2>
      <ul>
        {newest.slice(0, shown).map((index) => {
          const fid = points.fid[index]
          const group = COVER_GROUPS.find((entry) => entry.id === points.pg[index])
          return (
            <li key={fid} className="border-t border-line">
              <button
                type="button"
                onClick={() => onSelect(fid)}
                aria-current={fid === selectedFid || undefined}
                className={`grid min-h-12 w-full grid-cols-[1fr_auto] items-center gap-x-4 px-4 py-2 text-left hover:bg-wash sm:grid-cols-[8rem_1fr_14rem_6rem] ${
                  fid === selectedFid ? 'border-l-4 border-mark bg-wash' : ''
                }`}
              >
                <span className="font-semibold">
                  {dayToDate(meta.epoch, points.d[index]).toLocaleDateString(undefined, {
                    year: 'numeric',
                    month: 'short',
                    day: 'numeric',
                  })}
                </span>
                <span className="max-sm:text-right">
                  {countries[points.cc[index]]?.name ?? 'No country recorded'}
                </span>
                <span className="flex items-center gap-2 text-sm">
                  <span
                    className="swatch"
                    style={
                      group
                        ? { background: group.color }
                        : { borderColor: UNCLASSIFIED_COLOR, borderWidth: 2 }
                    }
                    aria-hidden
                  />
                  {group?.label ?? 'Unclassified'}
                </span>
                <span className="text-right text-sm text-ink-soft">
                  {points.pc[index]} photo{points.pc[index] === 1 ? '' : 's'}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
      {shown < newest.length && (
        <div className="border-t border-line p-4">
          <button type="button" className="btn" onClick={() => setShown((count) => count + PAGE)}>
            Show {Math.min(PAGE, newest.length - shown)} more
          </button>
        </div>
      )}
    </div>
  )
}
