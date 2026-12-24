import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import * as THREE from 'three'
import type { LookController } from '../lib/look'
import { previewUrl, type Direction } from '../lib/observation'

/**
 * Six GLOBE direction photos, mapped onto the inside of a cube.
 *
 * Face order for BoxGeometry is [+X, -X, +Y, -Y, +Z, -Z]. With the camera at
 * the origin looking down -Z, that reads as east, west, up, down, south,
 * north. Materials use BackSide so we see the inside of the cube, which
 * mirrors each face horizontally — the compositor mirrors the photo back.
 *
 * Every photo is centre-cropped to a square so it fills its face completely.
 * GLOBE photos come in 4:3, 16:9 and portrait, and fitting them whole left
 * uneven margins between faces; cropping trades the edges of the frame for a
 * continuous view.
 */
const FACE_ORDER: Direction[] = ['East', 'West', 'Upward', 'Downward', 'South', 'North']

/** Face texture resolution. */
const FACE_PX = 1024

/**
 * Horizontal field of view, in degrees. Comfortably past one 90° face, so the
 * view opens on a whole direction with a good part of its neighbours either
 * side. Much beyond this and the flat cube faces start to stretch at the
 * corners, which gnomonic projection makes unavoidable.
 */
const TARGET_HFOV = 118

const MISSING_FILL = '#dfe3dc'
const MISSING_GRID = '#cbd1ca'

/** Vertical FOV that yields TARGET_HFOV at the given viewport aspect. */
function baseFovFor(aspect: number): number {
  const half = THREE.MathUtils.degToRad(TARGET_HFOV) / 2
  const vertical = 2 * THREE.MathUtils.radToDeg(Math.atan(Math.tan(half) / Math.max(aspect, 0.2)))
  return THREE.MathUtils.clamp(vertical, 40, 94)
}

function drawMissing(ctx: CanvasRenderingContext2D, size: number) {
  ctx.fillStyle = MISSING_FILL
  ctx.fillRect(0, 0, size, size)
  // A faint grid keeps a blank face from reading as a rendering failure.
  ctx.strokeStyle = MISSING_GRID
  ctx.lineWidth = 2
  const step = size / 8
  ctx.beginPath()
  for (let i = 1; i < 8; i += 1) {
    ctx.moveTo(i * step, 0)
    ctx.lineTo(i * step, size)
    ctx.moveTo(0, i * step)
    ctx.lineTo(size, i * step)
  }
  ctx.stroke()
}

/**
 * Centre-crop the photo to a square face. Scaling to cover means the shorter
 * edge fills and the longer edge overflows, so a 4:3 photo loses about an
 * eighth from each side and a portrait photo loses top and bottom.
 */
function composeFace(image: HTMLImageElement | null, size = FACE_PX): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!

  if (!image) {
    drawMissing(ctx, size)
    return canvas
  }

  const scale = Math.max(size / image.naturalWidth, size / image.naturalHeight)
  const width = image.naturalWidth * scale
  const height = image.naturalHeight * scale

  // Undo the horizontal mirror that BackSide rendering introduces.
  ctx.translate(size, 0)
  ctx.scale(-1, 1)
  ctx.drawImage(image, (size - width) / 2, (size - height) / 2, width, height)
  return canvas
}

function loadImage(url: string, signal: AbortSignal): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = new Image()
    image.crossOrigin = 'anonymous'
    const done = (value: HTMLImageElement | null) => {
      image.onload = image.onerror = null
      resolve(signal.aborted ? null : value)
    }
    image.onload = () => done(image)
    image.onerror = () => done(null)
    signal.addEventListener('abort', () => done(null), { once: true })
    image.src = url
  })
}

interface Props {
  photos: Record<Direction, string | null>
  look: LookController
}

export default function PanoramaViewer({ photos, look }: Props) {
  const mountRef = useRef<HTMLDivElement>(null)
  const materialsRef = useRef<THREE.MeshBasicMaterial[]>([])
  const drawRef = useRef<() => void>(() => {})
  /** The vertical FOV actually in use, for scaling drags to the picture. */
  const fovRef = useRef(68)
  /** Every pointer currently down, so two fingers can be told from one. */
  const pointersRef = useRef(new Map<number, { x: number; y: number }>())
  const pinchRef = useRef<{ distance: number; zoom: number } | null>(null)

  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)

  // --- scene -------------------------------------------------------------
  useEffect(() => {
    const mount = mountRef.current
    if (!mount) return

    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false })
    } catch {
      setFailed(true)
      return
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.domElement.style.display = 'block'
    mount.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(68, 1.6, 0.1, 1000)
    const materials = FACE_ORDER.map(
      () =>
        new THREE.MeshBasicMaterial({
          side: THREE.BackSide,
          map: new THREE.CanvasTexture(composeFace(null, 256)),
        }),
    )
    materialsRef.current = materials
    const cube = new THREE.Mesh(new THREE.BoxGeometry(100, 100, 100), materials)
    scene.add(cube)

    // Draws on demand: when the view moves, a photo arrives or the size changes.
    const draw = () => {
      fovRef.current = THREE.MathUtils.clamp(baseFovFor(camera.aspect) * look.zoom, 30, 100)
      camera.fov = fovRef.current
      camera.updateProjectionMatrix()
      // Yaw runs anticlockwise; headings run clockwise from north.
      camera.quaternion.setFromEuler(
        new THREE.Euler(
          THREE.MathUtils.degToRad(look.pitch),
          THREE.MathUtils.degToRad(-look.heading),
          0,
          'YXZ',
        ),
      )
      renderer.render(scene, camera)
    }
    drawRef.current = draw

    const resize = () => {
      const { clientWidth, clientHeight } = mount
      if (clientWidth === 0 || clientHeight === 0) return
      renderer.setSize(clientWidth, clientHeight)
      camera.aspect = clientWidth / clientHeight
      draw()
    }
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(mount)
    const unsubscribe = look.subscribe(draw)

    /*
     * Pinching zooms the view, so the page must not zoom with it. Safari fires
     * its own gesture events for this; elsewhere a trackpad pinch arrives as
     * ctrl+wheel. A plain wheel is left alone so the panel keeps scrolling.
     */
    const swallow = (event: Event) => event.preventDefault()
    const gestures = ['gesturestart', 'gesturechange', 'gestureend']
    for (const name of gestures) mount.addEventListener(name, swallow)
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return
      event.preventDefault()
      look.zoomTo(look.zoomTarget + event.deltaY * 0.004)
    }
    mount.addEventListener('wheel', onWheel, { passive: false })

    return () => {
      unsubscribe()
      observer.disconnect()
      for (const name of gestures) mount.removeEventListener(name, swallow)
      mount.removeEventListener('wheel', onWheel)
      materials.forEach((material) => {
        material.map?.dispose()
        material.dispose()
      })
      cube.geometry.dispose()
      renderer.dispose()
      // dispose() frees GPU memory but keeps the WebGL context itself alive.
      // Chrome allows only ~16 at once and drops the OLDEST when it runs out,
      // which is the map created at page load. Without this the panel going
      // in and out eventually blanks the map.
      renderer.forceContextLoss()
      renderer.domElement.remove()
      materialsRef.current = []
      drawRef.current = () => {}
    }
  }, [look])

  // --- textures ----------------------------------------------------------
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    setLoading(true)

    const apply = (index: number, image: HTMLImageElement | null, size: number) => {
      const material = materialsRef.current[index]
      if (!material || signal.aborted) return
      material.map?.dispose()
      material.map = new THREE.CanvasTexture(composeFace(image, size))
      material.map.colorSpace = THREE.SRGBColorSpace
      material.needsUpdate = true
      drawRef.current()
    }

    const loadAll = (pick: (url: string) => string, size: number) =>
      Promise.all(
        FACE_ORDER.map(async (direction, index) => {
          const url = photos[direction]
          const image = url && (await loadImage(pick(url), signal))
          if (image) apply(index, image, size)
        }),
      )

    const run = async () => {
      // Blank every face first so photos never linger from the last selection.
      FACE_ORDER.forEach((_, index) => apply(index, null, 256))
      // data.globe.gov serves a ~6 KB small.jpg beside each original, so the
      // cube fills in almost immediately and sharpens a moment later.
      await loadAll(previewUrl, 512)
      if (signal.aborted) return
      setLoading(false)
      await loadAll((url) => url, FACE_PX)
    }

    void run()
    return () => controller.abort()
  }, [photos])

  // --- pointer and keyboard ----------------------------------------------
  const pointerDistance = () => {
    const [a, b] = [...pointersRef.current.values()]
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0
  }

  /** One finger looks around, two fingers pinch to zoom. */
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId)
    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    if (pointersRef.current.size === 2) {
      pinchRef.current = { distance: pointerDistance(), zoom: look.zoomTarget }
    }
  }

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const previous = pointersRef.current.get(event.pointerId)
    if (!previous) return
    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY })

    if (pointersRef.current.size >= 2) {
      const pinch = pinchRef.current
      const distance = pointerDistance()
      // Spreading the fingers narrows the field of view.
      if (pinch && distance > 0) look.zoomTo((pinch.zoom * pinch.distance) / distance)
      return
    }

    const degreesPerPixel = (fovRef.current / 68) * 0.24
    look.turnBy(
      -(event.clientX - previous.x) * degreesPerPixel,
      // A vertical swipe scrolls the page, so touch looks up and down with the
      // buttons instead.
      event.pointerType === 'touch' ? 0 : (event.clientY - previous.y) * degreesPerPixel,
    )
  }

  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    pointersRef.current.delete(event.pointerId)
    if (pointersRef.current.size < 2) pinchRef.current = null
  }

  const onKeyDown = (event: KeyboardEvent) => {
    const step = 7.5
    if (event.key === 'ArrowLeft') look.step(-step)
    else if (event.key === 'ArrowRight') look.step(step)
    else if (event.key === 'ArrowUp') look.step(0, step)
    else if (event.key === 'ArrowDown') look.step(0, -step)
    else return
    event.preventDefault()
  }

  if (failed) {
    return (
      <p className="border border-line bg-wash p-4 text-sm">
        This browser can't draw the 360° view. The photos are still shown below.
      </p>
    )
  }

  return (
    <div className="relative overflow-hidden bg-wash">
      <div
        ref={mountRef}
        role="application"
        aria-label="360 degree view from the site. Drag or use the arrow keys to look around."
        tabIndex={0}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onKeyDown={onKeyDown}
        className="aspect-[4/3] w-full cursor-grab touch-pan-y outline-offset-[-2px] active:cursor-grabbing sm:aspect-[16/10]"
      />

      {loading && (
        <p
          role="status"
          className="pointer-events-none absolute top-2 left-2 bg-sheet px-2 py-1 text-sm"
        >
          Loading photos…
        </p>
      )}

      <div className="absolute right-2 bottom-2 flex gap-1">
        <button
          type="button"
          aria-label="Zoom out"
          className="btn w-9 px-0 pointer-coarse:w-11"
          onClick={() => look.zoomTo(look.zoomTarget + 0.2)}
        >
          −
        </button>
        <button
          type="button"
          aria-label="Zoom in"
          className="btn w-9 px-0 pointer-coarse:w-11"
          onClick={() => look.zoomTo(look.zoomTarget - 0.2)}
        >
          +
        </button>
      </div>
    </div>
  )
}
