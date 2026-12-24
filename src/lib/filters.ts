import type { ExpressionSpecification, FilterSpecification } from 'maplibre-gl'
import type { Country, Filters, PointIndex } from './types'

/**
 * Translate the filter state into a MapLibre expression.
 *
 * Every filter runs in the style layer rather than by rebuilding the source,
 * so changing a date or a cover class costs one setFilter call instead of a
 * re-parse of every feature.
 */
export function toMapFilter(filters: Filters, countries: Country[]): FilterSpecification {
  const clauses: ExpressionSpecification[] = []

  if (filters.from !== null) clauses.push(['>=', ['get', 'd'], filters.from])
  if (filters.to !== null) clauses.push(['<=', ['get', 'd'], filters.to])

  if (filters.country) {
    const index = countries.findIndex((country) => country.code === filters.country)
    // An unknown code must match nothing rather than everything.
    clauses.push(['==', ['get', 'cc'], index < 0 ? -1 : index])
  }

  if (filters.photosOnly) clauses.push(['>', ['get', 'pc'], 0])

  if (filters.cover.length > 0) {
    const groups: ExpressionSpecification[] = filters.cover.map(
      (id) => ['get', `lc${id}`] as ExpressionSpecification,
    )
    if (filters.includeUnclassified) groups.push(['get', 'un'])
    clauses.push(['any', ...groups])
  } else if (!filters.includeUnclassified) {
    clauses.push(['!', ['get', 'un']])
  }

  if (clauses.length === 0) return true as unknown as FilterSpecification
  return ['all', ...clauses] as FilterSpecification
}

/** The same predicate as the map filter, for the count, the list and the panel. */
export function createMatcher(
  points: PointIndex,
  filters: Filters,
  countries: Country[],
): (index: number) => boolean {
  const { from, to, cover, includeUnclassified, photosOnly } = filters
  // 255 marks "no country" in the index, so an unknown code must not become it.
  const country = filters.country
    ? countries.findIndex((entry) => entry.code === filters.country)
    : null

  return (index) => {
    if (from !== null && points.d[index] < from) return false
    if (to !== null && points.d[index] > to) return false
    if (country !== null && points.cc[index] !== country) return false
    if (photosOnly && points.pc[index] === 0) return false

    const groups = points.lc[index]
    if (groups.length === 0) return includeUnclassified
    return cover.length === 0 || cover.some((id) => groups.includes(id))
  }
}

export function isActive(filters: Filters): boolean {
  return (
    filters.from !== null ||
    filters.to !== null ||
    filters.country !== null ||
    filters.cover.length > 0 ||
    !filters.includeUnclassified ||
    filters.photosOnly
  )
}
