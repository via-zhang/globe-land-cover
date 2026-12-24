import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import DetailPanel from './components/DetailPanel'
import FilterBar from './components/FilterBar'
import MapKey from './components/MapKey'
import MobileSheet, { PEEK } from './components/MobileSheet'
import ObservationList from './components/ObservationList'
import { Spinner } from './components/ui'
import { loadBootstrap, toGeoJSON, type Bootstrap } from './lib/data'
import { createMatcher, toMapFilter } from './lib/filters'
import { EMPTY_FILTERS, type Filters, type Projection, type ViewMode } from './lib/types'
import { useTheme } from './lib/theme'
import { useMediaQuery } from './lib/useMediaQuery'

const MapView = lazy(() => import('./components/MapView'))

function readUrl(): { fid: number | null; filters: Filters; view: ViewMode } {
  const params = new URLSearchParams(window.location.search)
  const int = (key: string) => {
    const value = params.get(key)
    if (value === null) return null
    const parsed = Number.parseInt(value, 10)
    return Number.isFinite(parsed) ? parsed : null
  }
  return {
    fid: int('fid'),
    view: params.get('view') === 'list' ? 'list' : 'map',
    filters: {
      from: int('from'),
      to: int('to'),
      country: params.get('country'),
      cover:
        params
          .get('cover')
          ?.split(',')
          .map((value) => Number.parseInt(value, 10))
          .filter((value) => Number.isInteger(value) && value >= 0 && value <= 7) ?? [],
      includeUnclassified: params.get('unclassified') !== '0',
      photosOnly: params.get('photos') === '1',
    },
  }
}

function writeUrl(fid: number | null, filters: Filters, view: ViewMode) {
  const params = new URLSearchParams()
  if (fid !== null) params.set('fid', String(fid))
  if (filters.from !== null) params.set('from', String(filters.from))
  if (filters.to !== null) params.set('to', String(filters.to))
  if (filters.country) params.set('country', filters.country)
  if (filters.cover.length > 0) params.set('cover', filters.cover.join(','))
  if (!filters.includeUnclassified) params.set('unclassified', '0')
  if (filters.photosOnly) params.set('photos', '1')
  if (view === 'list') params.set('view', 'list')
  const query = params.toString()
  window.history.replaceState(null, '', query ? `?${query}` : window.location.pathname)
}

export default function App() {
  const initial = useRef(readUrl())
  const [data, setData] = useState<Bootstrap | null>(null)
  const [loadError, setLoadError] = useState(false)
  const [filters, setFilters] = useState<Filters>(initial.current.filters)
  const [selectedFid, setSelectedFid] = useState<number | null>(initial.current.fid)
  const [fitBounds, setFitBounds] = useState<[number, number, number, number] | null>(null)
  const [basemapFailed, setBasemapFailed] = useState(false)
  const [mapAvailable, setMapAvailable] = useState(true)
  const [chosenView, setView] = useState<ViewMode>(initial.current.view)
  const [projection, setProjection] = useState<Projection>('globe')
  const [theme, toggleTheme] = useTheme()
  const wide = useMediaQuery('(min-width: 1024px)')
  const view = mapAvailable ? chosenView : 'list'

  useEffect(() => {
    loadBootstrap()
      .then((loaded) => {
        const { fid, filters: opened } = initial.current
        const country = loaded.countries.find((entry) => entry.code === opened.country)
        // A shared observation decides where the map opens; failing that, the country.
        if (fid === null && country?.bbox) setFitBounds(country.bbox)
        setData(loaded)
      })
      .catch((cause: unknown) => {
        console.error(cause)
        setLoadError(true)
      })
  }, [])

  useEffect(() => {
    writeUrl(selectedFid, filters, chosenView)
  }, [selectedFid, filters, chosenView])

  const geojson = useMemo(() => (data ? toGeoJSON(data.points) : null), [data])
  const mapFilter = useMemo(
    () => (data ? toMapFilter(filters, data.countries) : null),
    [filters, data],
  )
  const matches = useMemo(
    () => (data ? createMatcher(data.points, filters, data.countries) : null),
    [data, filters],
  )
  const matching = useMemo(
    () => (data && matches ? data.points.fid.map((_, index) => index).filter(matches) : []),
    [data, matches],
  )

  // fid values are contiguous from 1, but map explicitly rather than assume it.
  const indexByFid = useMemo(
    () => new Map(data?.points.fid.map((fid, index) => [fid, index])),
    [data],
  )
  const selectedIndex = selectedFid === null ? undefined : indexByFid.get(selectedFid)

  const selectedAt = useMemo<[number, number] | null>(
    () =>
      data && selectedIndex !== undefined
        ? [data.points.lon[selectedIndex], data.points.lat[selectedIndex]]
        : null,
    [data, selectedIndex],
  )

  // Rounding stacks sites on shared positions, where only the top one can be
  // clicked. The panel steps through the rest.
  const neighbours = useMemo(() => {
    if (!data || !selectedAt) return []
    const { lon, lat, fid } = data.points
    return matching
      .filter((index) => lon[index] === selectedAt[0] && lat[index] === selectedAt[1])
      .map((index) => fid[index])
  }, [data, matching, selectedAt])

  const updateFilters = useCallback(
    (next: Partial<Filters>) => {
      setFilters((current) => ({ ...current, ...next }))
      const country = data?.countries.find((entry) => entry.code === next.country)
      if (country?.bbox) setFitBounds(country.bbox)
    },
    [data],
  )

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      // An open photo handles its own Escape.
      if (event.key === 'Escape' && !document.querySelector('dialog[open]')) setSelectedFid(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  if (loadError) {
    return (
      <main className="grid h-full place-items-center px-6">
        <div className="max-w-md">
          <h1 className="text-xl font-bold">The observations could not be loaded</h1>
          <p className="mt-2">Check your connection, then reload the page.</p>
          <button type="button" className="btn mt-4" onClick={() => window.location.reload()}>
            Reload
          </button>
          {import.meta.env.DEV && (
            <p className="mt-4 text-sm text-ink-soft">
              Developing locally? Run <code>npm run data</code> to generate <code>public/data</code>.
            </p>
          )}
        </div>
      </main>
    )
  }

  if (!data || !geojson || !mapFilter) {
    return (
      <main className="grid h-full place-items-center">
        <Spinner label="Loading observations…" />
      </main>
    )
  }

  const panel = selectedFid !== null && (
    <DetailPanel
      fid={selectedFid}
      meta={data.meta}
      outlines={data.outlines}
      outsideFilters={selectedIndex !== undefined && !matches!(selectedIndex)}
      neighbours={neighbours}
      onSelect={setSelectedFid}
      onClose={() => setSelectedFid(null)}
    />
  )

  return (
    <div className="relative flex h-full flex-col">
      <FilterBar
        meta={data.meta}
        countries={data.countries}
        calendar={data.calendar}
        filters={filters}
        visible={matching.length}
        view={view}
        mapAvailable={mapAvailable}
        onChange={updateFilters}
        onReset={() => setFilters(EMPTY_FILTERS)}
        onViewChange={setView}
        theme={theme}
        onThemeToggle={toggleTheme}
      />

      <div className="relative flex min-h-0 flex-1">
        <main className="relative min-w-0 flex-1">
          {view === 'list' ? (
            <div className="flex h-full flex-col">
              {!mapAvailable && (
                <p className="border-b border-line bg-wash px-4 py-2 text-sm">
                  This browser can't draw the map, so observations are listed instead.
                </p>
              )}
              <div className="min-h-0 flex-1">
                <ObservationList
                  data={data}
                  matching={matching}
                  selectedFid={selectedFid}
                  onSelect={setSelectedFid}
                />
              </div>
            </div>
          ) : (
            <>
              <Suspense
                fallback={
                  <div className="grid h-full place-items-center">
                    <Spinner label="Loading map…" />
                  </div>
                }
              >
                <MapView
                  points={geojson}
                  outlines={data.outlines}
                  filter={mapFilter}
                  cover={filters.cover}
                  selectedFid={selectedFid}
                  selectedAt={selectedAt}
                  coveredBottom={
                    selectedFid !== null && !wide ? Math.round(window.innerHeight * PEEK) : 0
                  }
                  fitBounds={fitBounds}
                  projection={projection}
                  theme={theme}
                  onSelect={setSelectedFid}
                  onBasemapFallback={() => setBasemapFailed(true)}
                  onUnavailable={() => setMapAvailable(false)}
                />
              </Suspense>
              <MapKey
                meta={data.meta}
                filters={filters}
                onChange={updateFilters}
                projection={projection}
                onProjectionChange={setProjection}
                defaultOpen={wide}
              />
              {(basemapFailed || matching.length === 0) && (
                <p
                  role="status"
                  className="absolute inset-x-0 bottom-28 mx-auto w-fit max-w-[90%] border border-edge bg-sheet px-3 py-2 text-sm"
                >
                  {matching.length === 0
                    ? 'No observations match these filters.'
                    : 'The background map is unavailable. Observations are still shown.'}
                </p>
              )}
            </>
          )}
        </main>

        {panel &&
          (wide ? (
            <aside aria-label="Selected observation" className="w-120 shrink-0 border-l border-ink xl:w-136">
              {panel}
            </aside>
          ) : (
            <MobileSheet onClose={() => setSelectedFid(null)}>{panel}</MobileSheet>
          ))}
      </div>
    </div>
  )
}
