import { useEffect, useId, useRef, useState, type ReactNode } from 'react'

/** A header button plus the panel it opens. Closes on outside press or Escape. */
export function Popover({
  label,
  summary,
  active,
  children,
}: {
  label: string
  summary: string
  active: boolean
  children: (close: () => void) => ReactNode
}) {
  const [open, setOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const panelId = useId()

  useEffect(() => {
    if (!open) return
    const onDown = (event: PointerEvent) => {
      if (!wrapRef.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      // One Escape closes one thing: keep it from reaching the detail panel.
      event.stopPropagation()
      setOpen(false)
      buttonRef.current?.focus()
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    // On phones the panel spans the header, so the wrapper is not its anchor.
    <div ref={wrapRef} className="min-w-0 sm:relative">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        className={`btn w-full gap-2 text-left sm:w-auto sm:max-w-64 ${
          active ? 'border-ink bg-wash' : ''
        }`}
      >
        <span className="shrink-0 font-semibold">{label}</span>
        <span className="truncate text-ink-soft">{summary}</span>
        <svg viewBox="0 0 12 12" className="ml-auto h-3 w-3 shrink-0" aria-hidden>
          <path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      </button>

      {open && (
        <div
          id={panelId}
          className="absolute inset-x-3 top-full z-30 mt-1.5 max-h-[75dvh] overflow-y-auto rounded-[3px] border border-edge bg-sheet p-3 shadow-lg sm:right-auto sm:left-0 sm:w-88"
        >
          {children(() => {
            setOpen(false)
            buttonRef.current?.focus()
          })}
        </div>
      )}
    </div>
  )
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-t border-line px-4 py-5">
      <h3 className="mb-3 text-lg leading-tight font-semibold">{title}</h3>
      {children}
    </section>
  )
}

export function Spinner({ label }: { label: string }) {
  return (
    <div role="status" className="flex items-center gap-2 text-sm text-ink-soft">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-line border-t-ink" />
      {label}
    </div>
  )
}
