import { X } from 'lucide-react'
import { bi } from '../ui'

// DESIGN.md §6.26: once per device, a bubble pointing up at the child's picture, the grown-ups'
// way to change reader and reach the grown-up pages (through the gate).

const KEY = 'athena.hint.picture'

export function pictureHintSeen(): boolean {
  try {
    return localStorage.getItem(KEY) === 'seen'
  } catch {
    return true // storage blocked: no hint rather than one on every visit
  }
}
export function markPictureHintSeen(): void {
  try {
    localStorage.setItem(KEY, 'seen')
  } catch {
    /* private mode */
  }
}

export function PictureHint({ onDone }: { onDone: () => void }) {
  return (
    <button
      type="button"
      onClick={onDone}
      className="pointer-events-auto relative mt-3 flex max-w-72 items-start gap-2 rounded-md border border-sun-edge bg-sun-soft px-3 py-2 text-left font-ui text-small text-ink shadow-float"
    >
      {/* the point, up at the picture */}
      <span aria-hidden className="absolute -top-2 left-7 size-4 rotate-45 border-l border-t border-sun-edge bg-sun-soft" />
      <span>{bi('ठूला मान्छे: पढ्ने बच्चा फेर्न वा ठूला मान्छेका पृष्ठ खोल्न यो तस्बिर थिच्नुहोस्।', 'Grown-ups: tap the picture to change reader or open the grown-up pages.')}</span>
      <X size={16} aria-label={bi('बन्द', 'Close')} className="mt-0.5 shrink-0" />
    </button>
  )
}
