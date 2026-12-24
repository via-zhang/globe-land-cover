/** Where the visitor is looking from the site, shared by the 360° view and its buttons. */

const EASE = 0.16
const MAX_PITCH = 89.4

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value))

/** Degrees wrapped to [0, 360). */
export const wrap = (degrees: number) => ((degrees % 360) + 360) % 360

/**
 * Lives outside React: a drag changes the heading every frame, and putting
 * that in state would re-render the whole panel each time. Listeners run only
 * when something moved, so an idle panel costs nothing.
 */
export class LookController {
  /** Degrees clockwise from north. Unbounded, so turning past north is smooth. */
  heading = 0
  /** Degrees above the horizon. */
  pitch = 0
  /** Multiplies the field of view; below 1 is zoomed in. */
  zoom = 1

  private target = { heading: 0, pitch: 0, zoom: 1 }
  private listeners = new Set<() => void>()
  private frame = 0

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener)
    listener()
    return () => {
      this.listeners.delete(listener)
      if (this.listeners.size === 0) {
        cancelAnimationFrame(this.frame)
        this.frame = 0
      }
    }
  }

  /** Move by an amount at once, as a drag does. */
  turnBy(heading: number, pitch = 0) {
    this.heading += heading
    this.pitch = clamp(this.pitch + pitch, -MAX_PITCH, MAX_PITCH)
    this.target.heading = this.heading
    this.target.pitch = this.pitch
    this.schedule()
  }

  /** Ease to a heading, going the short way round. */
  turnTo(heading: number, pitch = 0) {
    const delta = wrap(heading - this.heading + 180) - 180
    this.target.heading = this.heading + delta
    this.target.pitch = clamp(pitch, -MAX_PITCH, MAX_PITCH)
    this.schedule()
  }

  /** Ease on by a step from wherever the view is already going, as arrow keys do. */
  step(heading: number, pitch = 0) {
    this.target.heading += heading
    this.target.pitch = clamp(this.target.pitch + pitch, -MAX_PITCH, MAX_PITCH)
    this.schedule()
  }

  get zoomTarget() {
    return this.target.zoom
  }

  zoomTo(zoom: number) {
    this.target.zoom = clamp(zoom, 0.5, 1.5)
    this.schedule()
  }

  reset() {
    this.heading = this.pitch = 0
    this.zoom = 1
    this.target = { heading: 0, pitch: 0, zoom: 1 }
    this.schedule()
  }

  private schedule() {
    if (this.frame === 0) this.frame = requestAnimationFrame(this.tick)
  }

  private tick = () => {
    this.frame = 0
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let moving = false
    for (const key of ['heading', 'pitch', 'zoom'] as const) {
      const delta = this.target[key] - this[key]
      if (still || Math.abs(delta) < (key === 'zoom' ? 0.002 : 0.1)) {
        this[key] = this.target[key]
      } else {
        this[key] += delta * EASE
        moving = true
      }
    }
    for (const listener of this.listeners) listener()
    if (moving) this.schedule()
  }
}
