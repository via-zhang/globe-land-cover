import { useEffect, useRef } from 'react'
import maplibregl, {
  type DataDrivenPropertyValueSpecification,
  type FilterSpecification,
  type StyleSpecification,
} from 'maplibre-gl'
import { COVER_GROUPS } from '../lib/cover'
import { MAP_PALETTES, paintBasemap, type MapPalette } from '../lib/mapPalette'
import type { Theme } from '../lib/theme'
import type { Projection } from '../lib/types'

const SOURCE = 'observations'
const OUTLINE_SOURCE = 'country-outlines'
const POINT_LAYER = 'observation-points'
const SELECTED_LAYER = 'observation-selected'

/** OpenFreeMap's light style: OpenStreetMap vector tiles, no API key. */
const STYLE_URL = 'https://tiles.openfreemap.org/styles/positron'

/** How long to wait for the basemap style before giving up on it. */
const STYLE_TIMEOUT_MS = 10000

/**
 * Used when the tile server cannot be reached. Plain background only; the
 * country outlines and observations are added on top from local data, so the
 * tool still works with no network beyond its own files.
 */
const FALLBACK_STYLE: StyleSpecification = {
  version: 8,
  sources: {},
  layers: [
    { id: 'background', type: 'background' },
  ],
}

/** Country borders the style already draws from OSM, restyled to match. */
const OSM_BOUNDARY_LAYERS = ['boundary_2', 'boundary_disputed']

/** Positions are rounded to about 1 km; closer in, that grid is all you see. */
const MAX_ZOOM = 13

/** Share of the shorter viewport edge the globe should span. */
const GLOBE_FILL = 0.88

/**
 * Zoom at which the whole world fills the frame. MapLibre's world is
 * 512·2^zoom pixels around, so flat it spans that width, and as a globe it
 * spans that divided by π.
 */
function worldZoom(projection: Projection, width: number, height: number): number {
  const zoom =
    projection === 'globe'
      ? Math.log2((GLOBE_FILL * Math.min(width, height) * Math.PI) / 512)
      : Math.log2(width / 512)
  return Math.max(0.6, Math.min(zoom, 3.2))
}

/**
 * The site's dominant class, or no fill where nothing was classified, which
 * is most of the file. While filtering by class, a site that matches on a
 * lesser class takes that class's colour, so the map shows what was asked for.
 */
function circleColor(
  cover: number[],
  palette: MapPalette,
): DataDrivenPropertyValueSpecification<string> {
  const colorOf = (id: number) => COVER_GROUPS.find((group) => group.id === id)?.color
  const byDominant = [
    'match',
    ['get', 'pg'],
    ...COVER_GROUPS.flatMap((group) => [group.id, group.color]),
    palette.hollow,
  ]
  // The style spec types these as fixed-arity tuples, which a spread of
  // runtime-length cases cannot satisfy; the shape is correct at run time.
  const expression =
    cover.length === 0
      ? byDominant
      : [
          'case',
          ['in', ['get', 'pg'], ['literal', cover]],
          byDominant,
          ...cover.flatMap((id) => [['get', `lc${id}`], colorOf(id)]),
          byDominant,
        ]
  return expression as unknown as DataDrivenPropertyValueSpecification<string>
}

interface Props {
  points: GeoJSON.FeatureCollection
  outlines: GeoJSON.FeatureCollection
  filter: FilterSpecification
  selectedFid: number | null
  /** [lon, lat] of the selection. */
  selectedAt: [number, number] | null
  /** Pixels of the map hidden behind the phone sheet. */
  coveredBottom: number
  /** [west, south, east, north] to fly to, or null. */
  fitBounds: [number, number, number, number] | null
  /** Cover classes being filtered to; empty means all. */
  cover: number[]
  projection: Projection
  theme: Theme
  onSelect: (fid: number) => void
  /** Called when the basemap tiles could not be loaded. */
  onBasemapFallback: () => void
  /** Called when this browser cannot draw the map at all. */
  onUnavailable: () => void
}

export default function MapView({
  points,
  outlines,
  filter,
  selectedFid,
  selectedAt,
  coveredBottom,
  fitBounds,
  cover,
  projection,
  theme,
  onSelect,
  onBasemapFallback,
  onUnavailable,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<maplibregl.Map | null>(null)
  const readyRef = useRef(false)
  const onSelectRef = useRef(onSelect)
  onSelectRef.current = onSelect
  // What the map should show when its style arrives, however long that takes.
  const latestRef = useRef({ theme, projection, filter, selectedFid, selectedAt, cover, coveredBottom })
  latestRef.current = { theme, projection, filter, selectedFid, selectedAt, cover, coveredBottom }
  const layersAddedRef = useRef(false)
  const fellBackRef = useRef(false)
  const onBasemapFallbackRef = useRef(onBasemapFallback)
  onBasemapFallbackRef.current = onBasemapFallback

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const start = latestRef.current
    let map: maplibregl.Map
    try {
      map = new maplibregl.Map({
        container,
        style: STYLE_URL,
        // A shared link opens on its observation.
        center: start.selectedAt ?? [10, 25],
        zoom: start.selectedAt
          ? 5
          : worldZoom(start.projection, container.clientWidth, container.clientHeight),
        minZoom: 0.5,
        maxZoom: MAX_ZOOM,
        attributionControl: false,
        // Points are the content here; a tilted horizon only gets in the way.
        pitchWithRotate: false,
        dragRotate: false,
      })
    } catch {
      onUnavailable()
      return
    }
    if (start.selectedAt && start.coveredBottom > 0) {
      map.panBy([0, start.coveredBottom / 2], { animate: false })
    }
    mapRef.current = map

    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right')
    map.addControl(new maplibregl.ScaleControl({ maxWidth: 110, unit: 'metric' }), 'bottom-right')
    map.addControl(
      new maplibregl.AttributionControl({
        compact: true,
        customAttribution:
          'Boundaries: <a href="https://www.naturalearthdata.com/">Natural Earth</a> · Observations: <a href="https://www.globe.gov/">NASA GLOBE</a> · Imagery: <a href="https://planetarycomputer.microsoft.com/">Planetary Computer</a>',
      }),
      'bottom-right',
    )

    // Adding the layers is split out and made idempotent so it can run again
    // against the offline fallback style if the basemap never arrives.
    const addAppLayers = () => {
      if (layersAddedRef.current || map.getLayer(POINT_LAYER)) return
      // Projection is not a constructor option in MapLibre 5, so it is applied
      // as soon as the style is ready — before the first layer is added, so
      // there is no flash of the wrong projection.
      map.setProjection({ type: latestRef.current.projection })

      const palette = MAP_PALETTES[latestRef.current.theme]
      paintBasemap(map, palette)

      // The basemap's own borders carry the close-up view, where Natural
      // Earth's 1:110m outlines would be far too coarse.
      for (const id of OSM_BOUNDARY_LAYERS) {
        if (!map.getLayer(id)) continue
        map.setPaintProperty(id, 'line-opacity', [
          'interpolate',
          ['linear'],
          ['zoom'],
          3, 0,
          5, 0.8,
          10, 0.6,
        ])
        map.setPaintProperty(id, 'line-width', [
          'interpolate',
          ['linear'],
          ['zoom'],
          3, 0.6,
          8, 1.2,
        ])
      }

      map.addSource(OUTLINE_SOURCE, { type: 'geojson', data: outlines })
      map.addSource(SOURCE, { type: 'geojson', data: points })

      // Natural Earth outlines carry the world view: one clean, continuous
      // border per country, fading out as the OSM boundaries take over.
      map.addLayer({
        id: 'country-outline',
        type: 'line',
        source: OUTLINE_SOURCE,
        paint: {
          'line-color': palette.border,
          'line-width': ['interpolate', ['linear'], ['zoom'], 1, 0.6, 4, 1],
          'line-opacity': ['interpolate', ['linear'], ['zoom'], 1, 0.8, 4, 0.7, 5.5, 0],
        },
      })

      map.addLayer({
        id: POINT_LAYER,
        type: 'circle',
        source: SOURCE,
        // Classified sites draw over unclassified ones, whose `pg` is -1.
        layout: { 'circle-sort-key': ['get', 'pg'] },
        paint: {
          'circle-color': circleColor(latestRef.current.cover, palette),
          'circle-radius': [
            'interpolate',
            ['linear'],
            ['zoom'],
            1, 2,
            4, 3,
            8, 5,
            12, 7.5,
          ],
          // Hollow rings where nothing was classified.
          'circle-opacity': ['case', ['get', 'un'], 0.5, 1],
          'circle-stroke-color': ['case', ['get', 'un'], palette.ring, palette.outline],
          'circle-stroke-opacity': ['case', ['get', 'un'], 0.6, 0.75],
          'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 1, 0.4, 8, 1],
        },
      })

      map.addLayer({
        id: SELECTED_LAYER,
        type: 'circle',
        source: SOURCE,
        filter: ['==', ['get', 'fid'], -1],
        paint: {
          // An open ring, so the class colour stays visible inside it.
          'circle-opacity': 0,
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 1, 7, 10, 13],
          'circle-stroke-color': palette.mark,
          'circle-stroke-width': 3.5,
        },
      })

      layersAddedRef.current = true
      readyRef.current = true
      map.setFilter(POINT_LAYER, latestRef.current.filter)
      map.setFilter(SELECTED_LAYER, ['==', ['get', 'fid'], latestRef.current.selectedFid ?? -1])
    }

    // Not `load`, which also waits for every tile in view: on a slow connection
    // the observations should not have to wait for the background.
    map.on('style.load', addAppLayers)

    /*
     * If the basemap style never loads, MapLibre never fires `style.load`, so the
     * observations are never added either and the map is simply blank. Swap in
     * a local style built from the country outlines we already ship, so the
     * data stays usable without the tile server.
     */
    const useFallbackBasemap = () => {
      if (layersAddedRef.current || fellBackRef.current) return
      fellBackRef.current = true
      onBasemapFallbackRef.current()
      map.setStyle(FALLBACK_STYLE, { diff: false })
    }

    const styleTimer = window.setTimeout(useFallbackBasemap, STYLE_TIMEOUT_MS)
    map.on('error', () => {
      // Individual tile errors are routine; only a style that never loads at
      // all leaves the map empty.
      if (!map.isStyleLoaded()) useFallbackBasemap()
    })

    const pick = (event: maplibregl.MapMouseEvent) => {
      if (!map.getLayer(POINT_LAYER)) return
      // A small box makes 2-3 px dots reachable by touch as well as mouse.
      const pad = 8
      const features = map.queryRenderedFeatures(
        [
          [event.point.x - pad, event.point.y - pad],
          [event.point.x + pad, event.point.y + pad],
        ],
        { layers: [POINT_LAYER] },
      )
      if (features.length === 0) return
      const distance = (feature: (typeof features)[number]) => {
        const at = map.project((feature.geometry as GeoJSON.Point).coordinates as [number, number])
        return Math.hypot(at.x - event.point.x, at.y - event.point.y)
      }
      // The nearest site wins; ties keep the one drawn on top.
      const nearest = features.reduce((a, b) => (distance(b) < distance(a) ? b : a))
      const fid = nearest.properties?.fid
      if (typeof fid === 'number') onSelectRef.current(fid)
    }
    map.on('click', pick)

    const enter = () => {
      map.getCanvas().style.cursor = 'pointer'
    }
    const leave = () => {
      map.getCanvas().style.cursor = ''
    }
    map.on('mouseenter', POINT_LAYER, enter)
    map.on('mouseleave', POINT_LAYER, leave)

    return () => {
      readyRef.current = false
      window.clearTimeout(styleTimer)
      map.remove()
      mapRef.current = null
    }
    // The map is created once; data and filters flow through the effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !readyRef.current) return
    map.setFilter(POINT_LAYER, filter)
  }, [filter])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !readyRef.current) return
    map.setFilter(SELECTED_LAYER, ['==', ['get', 'fid'], selectedFid ?? -1])
  }, [selectedFid])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !readyRef.current) return
    map.setPaintProperty(POINT_LAYER, 'circle-color', circleColor(cover, MAP_PALETTES[theme]))
  }, [cover, theme])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !readyRef.current) return
    const palette = MAP_PALETTES[theme]
    paintBasemap(map, palette)
    map.setPaintProperty('country-outline', 'line-color', palette.border)
    map.setPaintProperty(POINT_LAYER, 'circle-stroke-color', [
      'case',
      ['get', 'un'],
      palette.ring,
      palette.outline,
    ])
    map.setPaintProperty(SELECTED_LAYER, 'circle-stroke-color', palette.mark)
  }, [theme])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !readyRef.current) return
    map.setProjection({ type: projection })
    const { clientWidth, clientHeight } = map.getContainer()
    // From a world view, stay on a world view.
    if (map.getZoom() < 3) map.easeTo({ zoom: worldZoom(projection, clientWidth, clientHeight) })
  }, [projection])

  // Bring the selection into view if it is off screen or behind the sheet.
  const [lon, lat] = selectedAt ?? [null, null]
  useEffect(() => {
    const map = mapRef.current
    if (!map || lon === null || lat === null) return
    // The panel may just have opened beside the map.
    map.resize()
    const { clientWidth, clientHeight } = map.getContainer()
    const bottom = clientHeight - coveredBottom
    const at = map.project([lon, lat])
    const margin = 32
    const inView =
      map.getBounds().contains([lon, lat]) &&
      at.x > margin &&
      at.x < clientWidth - margin &&
      at.y > margin &&
      at.y < bottom - margin
    if (inView) return
    map.easeTo({
      center: [lon, lat],
      zoom: Math.max(map.getZoom(), 4),
      offset: [0, -coveredBottom / 2],
      duration: 700,
    })
  }, [lon, lat, coveredBottom])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !fitBounds) return
    map.fitBounds(fitBounds, { padding: 64, maxZoom: 9, duration: 900 })
  }, [fitBounds])

  // The inner div is the map container. It has to be a child rather than the
  // positioned element itself: maplibre-gl.css is unlayered, so its
  // `.maplibregl-map { position: relative }` outranks any Tailwind utility
  // placed on the same element and collapses the box to zero height.
  return (
    <div className="absolute inset-0">
      <div ref={containerRef} className="h-full w-full" />
    </div>
  )
}
