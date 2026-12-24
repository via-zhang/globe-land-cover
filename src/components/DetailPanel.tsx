import { useEffect, useState } from 'react'
import { loadObservation } from '../lib/data'
import { formatCoordinate, formatDate } from '../lib/format'
import { featurePhotos } from '../lib/observation'
import type { Meta, Observation } from '../lib/types'
import Attributes from './Attributes'
import LocatorGlobe from './LocatorGlobe'
import RemoteSensing from './RemoteSensing'
import SiteView from './SiteView'
import { Section, Spinner } from './ui'

interface Props {
  fid: number
  meta: Meta
  outlines: GeoJSON.FeatureCollection
  outsideFilters: boolean
  /** Every shown observation at this rounded position, including this one. */
  neighbours: number[]
  onSelect: (fid: number) => void
  onClose: () => void
}

export default function DetailPanel({
  fid,
  meta,
  outlines,
  outsideFilters,
  neighbours,
  onSelect,
  onClose,
}: Props) {
  const [loaded, setLoaded] = useState<Observation | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    setError(null)
    loadObservation(fid, meta.shardSize)
      .then((record) => {
        if (!live) return
        if (record) setLoaded(record)
        else setError('This observation is not in the data. The link may be out of date.')
      })
      .catch(() => {
        if (live) setError('Could not load this observation. Check your connection and try again.')
      })
    return () => {
      live = false
    }
  }, [fid, meta.shardSize])

  // Never show the previous record under a new selection.
  const observation = loaded?.fid === fid ? loaded : null
  const features = observation ? featurePhotos(observation) : []
  const position = neighbours.indexOf(fid)

  return (
    <div className="flex h-full flex-col bg-sheet">
      <header className="flex items-center gap-3 border-b border-line px-4 py-3">
        {observation && (
          <LocatorGlobe lon={observation.lon} lat={observation.lat} outlines={outlines} />
        )}
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-xl leading-tight font-bold">
            {observation ? formatDate(String(observation.MeasuredDate)) : 'Observation'}
          </h2>
          {observation && (
            <p className="text-sm text-ink-soft">
              {observation.CountryName !== undefined && `${observation.CountryName}, `}
              <span className="whitespace-nowrap">
                near {formatCoordinate(observation.lon, observation.lat)}
              </span>
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close observation"
          className="btn shrink-0"
        >
          Close
        </button>
      </header>

      {position >= 0 && neighbours.length > 1 && (
        <nav
          aria-label="Observations at this location"
          className="flex items-center gap-2 border-b border-line bg-wash px-4 py-1.5 text-sm"
        >
          <p className="flex-1">
            {(position + 1).toLocaleString()} of {neighbours.length.toLocaleString()} near this spot
          </p>
          <button
            type="button"
            className="btn"
            disabled={position === 0}
            onClick={() => onSelect(neighbours[position - 1])}
          >
            Previous
          </button>
          <button
            type="button"
            className="btn"
            disabled={position === neighbours.length - 1}
            onClick={() => onSelect(neighbours[position + 1])}
          >
            Next
          </button>
        </nav>
      )}

      {outsideFilters && (
        <p className="border-b border-line bg-wash px-4 py-2 text-sm">
          The current filters hide this observation on the map.
        </p>
      )}

      <div
        // Scrollable regions need to be reachable by keyboard.
        tabIndex={0}
        role="region"
        aria-label="Observation details"
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-[env(safe-area-inset-bottom)] outline-offset-[-2px]"
      >
        {error && <p className="px-4 py-6">{error}</p>}
        {!observation && !error && (
          <div className="px-4 py-6">
            <Spinner label="Loading observation…" />
          </div>
        )}

        {observation && (
          // Keyed, so each observation opens facing north with nothing carried over.
          <div key={fid}>
            <SiteView observation={observation} />
            <RemoteSensing
              fid={fid}
              lon={observation.lon}
              lat={observation.lat}
              measuredDate={String(observation.MeasuredDate)}
            />
            {features.length > 0 && (
              <Section title="Other photos">
                <ul className="grid grid-cols-2 gap-2">
                  {features.map((photo, index) => (
                    <li key={photo.url} className="text-sm">
                      <a href={photo.url} target="_blank" rel="noreferrer noopener">
                        <img
                          src={photo.url}
                          alt={photo.caption ?? `Feature photo ${index + 1}`}
                          loading="lazy"
                          className="aspect-[4/3] w-full bg-wash object-cover"
                        />
                      </a>
                      {photo.caption}
                    </li>
                  ))}
                </ul>
              </Section>
            )}
            <Attributes observation={observation} />
          </div>
        )}
      </div>
    </div>
  )
}
