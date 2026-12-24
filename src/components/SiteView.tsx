import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { groupColor } from '../lib/cover'
import { LookController, wrap } from '../lib/look'
import {
  DIRECTION_LABEL,
  DIRECTIONS,
  directionPhotos,
  parseClassifications,
  type Classification,
  type Direction,
} from '../lib/observation'
import type { Observation } from '../lib/types'
import PhotoGrid from './PhotoGrid'

// Three.js is only needed once there is a panorama to draw.
const PanoramaViewer = lazy(() => import('./PanoramaViewer'))

const COMPASS: Direction[] = ['North', 'East', 'South', 'West']

const HEADING: Record<Direction, [heading: number, pitch: number]> = {
  North: [0, 0],
  East: [90, 0],
  South: [180, 0],
  West: [270, 0],
  Upward: [0, 90],
  Downward: [0, -90],
}

function facingOf(look: LookController): Direction {
  if (look.pitch > 55) return 'Upward'
  if (look.pitch < -55) return 'Downward'
  return COMPASS[Math.round(wrap(look.heading) / 90) % 4]
}

/** What the observer saw: the photos and, per direction, what they recorded. */
export default function SiteView({ observation }: { observation: Observation }) {
  const [look] = useState(() => new LookController())
  const [facing, setFacing] = useState<Direction>('North')

  const photos = useMemo(() => directionPhotos(observation), [observation])
  const classes = useMemo(
    () =>
      Object.fromEntries(
        COMPASS.map((direction) => [
          direction,
          parseClassifications(observation[`${direction}Classifications`]),
        ]),
      ) as Partial<Record<Direction, Classification[]>>,
    [observation],
  )

  useEffect(() => look.subscribe(() => setFacing(facingOf(look))), [look])

  const available = DIRECTIONS.filter((direction) => photos[direction] !== null).length
  const classified = COMPASS.some((direction) => classes[direction]?.length)
  const site = observation.MucDescription
  if (available === 0 && !classified && site === undefined) return null

  const entries = classes[facing] ?? []
  const caption = observation[`${facing}Caption`]

  return (
    <section className="px-4 py-5" aria-label="View from the site">
      {(available > 0 || classified) && (
        <>
          {available > 0 && (
            <Suspense fallback={<div className="aspect-[4/3] bg-wash sm:aspect-[16/10]" />}>
              <PanoramaViewer photos={photos} look={look} />
            </Suspense>
          )}

          <div className="mt-2 grid grid-cols-6 gap-1" role="group" aria-label="Look towards">
            {DIRECTIONS.map((direction) => (
              <button
                key={direction}
                type="button"
                onClick={() => {
                  const [heading, pitch] = HEADING[direction]
                  // Looking up or down keeps the heading you already had.
                  look.turnTo(pitch === 0 ? heading : look.heading, pitch)
                }}
                aria-pressed={facing === direction}
                className="btn px-1"
              >
                {DIRECTION_LABEL[direction]}
              </button>
            ))}
          </div>

          <div className="mt-3 min-h-16">
            {typeof caption === 'string' && <p className="mb-1.5">{caption}</p>}
            {entries.length > 0 ? (
              <ul className="space-y-1">
                {entries.map((entry, index) => (
                  <li key={`${entry.code}-${index}`} className="flex items-baseline gap-2 text-sm">
                    <span
                      className="swatch self-center"
                      style={{ background: groupColor(entry.group) }}
                      aria-hidden
                    />
                    <span className="w-10 shrink-0 text-right font-semibold">{entry.percent}%</span>
                    <span>{entry.label}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-ink-soft">
                {facing === 'Upward' || facing === 'Downward'
                  ? 'Land cover is only recorded for the four compass directions.'
                  : 'No land cover recorded in this direction.'}
              </p>
            )}
          </div>
        </>
      )}

      {site !== undefined && (
        <p className="mt-3 border-l-4 border-ink pl-3">
          <span className="block text-sm text-ink-soft">
            Whole site{observation.MucCode !== undefined ? `, MUC ${observation.MucCode}` : ''}
          </span>
          {String(site)}
        </p>
      )}

      {available > 0 && (
        <details className="mt-4">
          <summary className="btn">View uncropped photos ({available} of 6)</summary>
          <div className="mt-2">
            <PhotoGrid photos={photos} />
          </div>
        </details>
      )}
    </section>
  )
}
