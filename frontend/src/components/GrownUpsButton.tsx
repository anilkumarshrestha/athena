import { Lock, X } from 'lucide-react'
import { useState } from 'react'
import { bi } from '../ui'

// DESIGN.md §6.26: the grown-ups' one door out of the child's screens. Small, labelled, with a
// lock; the gate behind it (App: /grownups) keeps a child out. A hint beside it, once per device.

const HINT_KEY = 'athena.hint.grownups'

function hintSeen(): boolean {
  try {
    return localStorage.getItem(HINT_KEY) === 'seen'
  } catch {
    return true // storage blocked: no hint rather than one every time
  }
}
function markHintSeen(): void {
  try {
    localStorage.setItem(HINT_KEY, 'seen')
  } catch {
    /* private mode */
  }
}

export function GrownUpsButton({ hint = false }: { hint?: boolean }) {
  const [showHint, setShowHint] = useState(() => hint && !hintSeen())
  const done = () => (markHintSeen(), setShowHint(false))
  return (
    <div className="flex items-start gap-2">
      <a
        href="/grownups"
        data-tap="nav"
        onClick={done}
        className="pointer-events-auto flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border border-line-strong bg-card px-3 font-ui text-small font-semibold text-ink-2 shadow-float hover:text-ink"
      >
        <Lock size={16} strokeWidth={2} aria-hidden /> {bi('ठूला मान्छे', 'Grown-ups')}
      </a>
      {showHint && (
        <button
          type="button"
          onClick={done}
          className="pointer-events-auto flex min-h-11 max-w-64 items-center gap-2 rounded-md border border-sun-edge bg-sun-soft px-3 py-1.5 text-left font-ui text-small text-ink shadow-float"
        >
          <span>{bi('ठूला मान्छे: यहाँबाट पढ्ने बच्चा फेर्नुहोस्, प्रगति र सेटिङ हेर्नुहोस्।', 'Grown-ups: change reader, see progress and settings here.')}</span>
          <X size={16} aria-label={bi('बन्द', 'Close')} className="shrink-0" />
        </button>
      )}
    </div>
  )
}
