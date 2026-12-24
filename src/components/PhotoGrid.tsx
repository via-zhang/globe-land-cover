import { useEffect, useRef, useState } from 'react'
import { DIRECTION_LABEL, DIRECTIONS, previewUrl, type Direction } from '../lib/observation'

/** The direction photos as taken. The 360° view crops them to squares. */
export default function PhotoGrid({ photos }: { photos: Record<Direction, string | null> }) {
  const [open, setOpen] = useState<Direction | null>(null)
  const dialogRef = useRef<HTMLDialogElement>(null)

  // showModal brings the focus trap, focus return and inert background.
  useEffect(() => {
    if (open) dialogRef.current?.showModal()
  }, [open])

  return (
    <>
      <ul className="grid grid-cols-3 gap-1.5">
        {DIRECTIONS.filter((direction) => photos[direction] !== null).map((direction) => (
          <li key={direction}>
            <button
              type="button"
              onClick={() => setOpen(direction)}
              className="block w-full text-left text-sm"
            >
              <img
                src={previewUrl(photos[direction]!)}
                alt=""
                loading="lazy"
                onError={(event) => {
                  const full = photos[direction]!
                  if (event.currentTarget.src !== full) event.currentTarget.src = full
                }}
                className="aspect-[4/3] w-full bg-wash object-cover"
              />
              {DIRECTION_LABEL[direction]}
            </button>
          </li>
        ))}
      </ul>

      {open && (
        <dialog
          ref={dialogRef}
          aria-label={`Photo facing ${DIRECTION_LABEL[open].toLowerCase()}`}
          onClose={() => setOpen(null)}
          // A press on the backdrop lands on the dialog element itself.
          onClick={(event) => event.target === event.currentTarget && dialogRef.current?.close()}
          className="m-auto max-w-[min(64rem,calc(100vw-1.5rem))] bg-sheet text-ink backdrop:bg-black/80"
        >
          <div className="flex items-center justify-between gap-4 p-2 pl-4">
            <p className="font-semibold">{DIRECTION_LABEL[open]}</p>
            <button type="button" onClick={() => dialogRef.current?.close()} className="btn">
              Close
            </button>
          </div>
          <img
            src={photos[open]!}
            alt={`View facing ${DIRECTION_LABEL[open].toLowerCase()} from the site`}
            className="max-h-[80dvh] w-full object-contain"
          />
        </dialog>
      )}
    </>
  )
}
