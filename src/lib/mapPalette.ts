import type { Map as MapLibreMap } from 'maplibre-gl'
import type { Theme } from './theme'

/** Map colours per theme. Kept beside, not in, index.css: MapLibre cannot read CSS variables. */
export interface MapPalette {
  land: string
  water: string
  /** Parks, woods, towns and buildings, barely apart from the land. */
  shade: string
  road: string
  casing: string
  border: string
  label: string
  waterLabel: string
  halo: string
  /** Outline of a classified point. */
  outline: string
  /** Outline and fill of an unclassified point. */
  ring: string
  hollow: string
  mark: string
}

export const MAP_PALETTES: Record<Theme, MapPalette> = {
  light: {
    land: '#f3f4ef',
    water: '#d3dfe3',
    shade: '#e8eae3',
    road: '#ffffff',
    casing: '#d8dbd4',
    border: '#8b968f',
    label: '#1b2a24',
    waterLabel: '#48617a',
    halo: '#ffffff',
    outline: '#1b2a24',
    ring: '#6b7770',
    hollow: '#ffffff',
    mark: '#8a1a9b',
  },
  dark: {
    land: '#3b4740',
    water: '#1e2d32',
    shade: '#344039',
    road: '#59675f',
    casing: '#2d3732',
    border: '#8c9a91',
    label: '#edf1ec',
    waterLabel: '#9db4c0',
    halo: '#28312c',
    outline: '#edf1ec',
    ring: '#b3bfb7',
    hollow: '#1f2723',
    mark: '#e79bf5',
  },
}

/** Recolours the basemap in place, so a theme change reloads nothing. */
export function paintBasemap(map: MapLibreMap, palette: MapPalette) {
  for (const { id, type, source } of map.getStyle().layers as Array<{
    id: string
    type: string
    source?: string
  }>) {
    if (type === 'background') map.setPaintProperty(id, 'background-color', palette.land)
    // Only the tile layers; the app's own are painted where they are added.
    if (source !== 'openmaptiles') continue

    if (type === 'fill') {
      map.setPaintProperty(id, 'fill-color', id === 'water' ? palette.water : palette.shade)
      if (id === 'building') map.setPaintProperty(id, 'fill-outline-color', palette.casing)
    } else if (type === 'line') {
      const color = id.startsWith('boundary')
        ? palette.border
        : id.startsWith('waterway')
          ? palette.water
          : /inner|dashline/.test(id)
            ? palette.road
            : palette.casing
      map.setPaintProperty(id, 'line-color', color)
    } else if (type === 'symbol' && !id.includes('shield')) {
      map.setPaintProperty(id, 'text-color', id.startsWith('water') ? palette.waterLabel : palette.label)
      map.setPaintProperty(id, 'text-halo-color', palette.halo)
    }
  }
}
