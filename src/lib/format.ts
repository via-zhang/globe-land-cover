/** Human labels for the GeoPackage's column names. */
const LABELS: Record<string, string> = {
  DataSource: 'Data source',
  CountryName: 'Country',
  DryGround: 'Dry ground',
  LeavesOnTrees: 'Leaves on trees',
  RainingSnowing: 'Raining or snowing',
  SnowIce: 'Snow or ice',
  StandingWater: 'Standing water',
}

export function label(column: string): string {
  if (LABELS[column]) return LABELS[column]
  return column
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/^./, (c) => c.toUpperCase())
}

/** Single-letter MUC modifiers used by the GLOBE data entry site. */
const MUC_DETAIL: Record<string, string> = {
  b: 'Broad leaved',
  n: 'Needle leaved',
  c: 'Coniferous',
  l: 'Leafless / deciduous',
}

export function formatValue(column: string, value: string | number | undefined): string {
  if (value === undefined || value === null || value === '') return '—'
  const text = String(value)

  if (text === 'true') return 'Yes'
  if (text === 'false') return 'No'

  if (column === 'MucDetails') return MUC_DETAIL[text] ?? text
  if (column === 'Elevation') {
    const n = Number(text)
    return Number.isFinite(n) ? `${Math.round(n)} m` : text
  }

  return text
}

export function formatDate(value: string): string {
  const date = new Date(`${value.slice(0, 10)}T00:00:00`)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
}

/** Positions are published to two decimals, about 1 km. */
export function formatCoordinate(lon: number, lat: number): string {
  const ns = lat >= 0 ? 'N' : 'S'
  const ew = lon >= 0 ? 'E' : 'W'
  return `${Math.abs(lat).toFixed(2)}° ${ns}, ${Math.abs(lon).toFixed(2)}° ${ew}`
}

/** Day index since the epoch → Date, and back. */
export function dayToDate(epoch: string, day: number): Date {
  const base = new Date(`${epoch}T00:00:00`)
  base.setDate(base.getDate() + day)
  return base
}

export function dateToDay(epoch: string, date: Date): number {
  const base = new Date(`${epoch}T00:00:00`)
  const local = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  return Math.round((local.getTime() - base.getTime()) / 86_400_000)
}
