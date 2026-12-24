import { useEffect, useState } from 'react'
import { formatDate } from '../lib/format'
import { loadChips, type Chip } from '../lib/planetary'
import { Section, Spinner } from './ui'

interface Props {
  fid: number
  lon: number
  lat: number
  measuredDate: string
}

/**
 * Satellite context for the 2 km square around the observation, from the
 * Planetary Computer. Results are cached per observation so re-selecting a
 * point on the map costs nothing.
 */
const cache = new Map<number, Chip[]>()

export default function RemoteSensing({ fid, lon, lat, measuredDate }: Props) {
  const [chips, setChips] = useState<Chip[] | null>(() => cache.get(fid) ?? null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const cached = cache.get(fid)
    if (cached) {
      setChips(cached)
      setError(null)
      return
    }

    const controller = new AbortController()
    setChips(null)
    setError(null)

    loadChips(lon, lat, measuredDate, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return
        cache.set(fid, result)
        setChips(result)
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return
        setError(cause instanceof Error ? cause.message : 'Request failed')
      })

    return () => controller.abort()
  }, [fid, lon, lat, measuredDate])

  if (error) {
    return (
      <Section title="The same place from above">
        <p className="text-sm">
          The satellite service (Microsoft Planetary Computer) did not respond. Close this
          observation and open it again to retry.
        </p>
      </Section>
    )
  }

  if (!chips) {
    return (
      <Section title="The same place from above">
        <div className="space-y-2">
          <Spinner label="Searching satellite archives…" />
          <div className="grid grid-cols-2 gap-2">
            {[0, 1, 2, 3].map((index) => (
              <div key={index} className="aspect-square bg-wash" />
            ))}
          </div>
        </div>
      </Section>
    )
  }

  // Layers with no coverage here are dropped rather than shown as placeholders;
  // if nothing covers the point at all, the section does not appear.
  const covered = chips.filter((chip) => chip.imageUrl !== null)
  if (covered.length === 0) return null

  return (
    <Section title="The same place from above">
      <div className="grid grid-cols-2 gap-2">
        {covered.map((chip) => (
          <figure key={chip.key} className="min-w-0">
            <img
              src={chip.imageUrl!}
              alt={`${chip.title} covering 2 by 2 kilometers around the observation`}
              loading="lazy"
              // Matches the CORS request the missing-data check already made,
              // so the browser reuses that cache entry instead of refetching.
              crossOrigin="anonymous"
              className="aspect-square w-full bg-wash object-cover"
            />
            <figcaption className="mt-1 text-sm">
              <p className="font-semibold">{chip.title}</p>
              {chip.date && <p className="text-ink-soft">{formatDate(chip.date)}</p>}
              {chip.note && <p className="text-ink-soft">{chip.note}</p>}
            </figcaption>
          </figure>
        ))}
      </div>

      <p className="mt-3 text-sm text-ink-soft">
        Each image covers 2 km × 2 km around the approximate site, from Microsoft Planetary
        Computer.
      </p>
    </Section>
  )
}
