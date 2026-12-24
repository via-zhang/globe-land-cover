import groups from './coverGroups.json'
import type { CoverGroup } from './types'

/**
 * The eight land cover classes, shared with scripts/build_data.py.
 *
 * The colours were searched for, not picked: every pair stays apart under
 * simulated protan, deutan and tritan vision. That needs very light and very
 * dark steps, so always draw them with an outline (`.swatch` in index.css).
 */
export const COVER_GROUPS: CoverGroup[] = groups.map(({ id, label, color }) => ({
  id,
  label,
  color,
}))

/** For HTML only; the map has its own in mapPalette.ts. */
export const UNCLASSIFIED_COLOR = 'var(--color-edge)'

const COLOR_BY_ALIAS = new Map(
  groups.flatMap((group) => group.aliases.map((alias) => [alias, group.color] as const)),
)

/** Colour for a raw MUC group name such as "Closed Forest". */
export function groupColor(name: string): string {
  return COLOR_BY_ALIAS.get(name) ?? UNCLASSIFIED_COLOR
}
