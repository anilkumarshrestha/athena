import { Volume2 } from 'lucide-react'
import { say } from '../speech'
import { bi } from '../ui'

// DESIGN.md §6.11: replay a spoken instruction. Sits next to every line the buddy says, so a
// child who missed it (or whose browser blocked sound before the first tap) can hear it again.
// 64px, never icon-only for screen readers.
export function SpeakButton({ urls, size = 'tap', className = '' }: { urls: string[]; size?: 'tap' | 'core'; className?: string }) {
  return (
    <button
      type="button"
      onClick={() => say(...urls)}
      aria-label={bi('फेरि सुन्नुस्', 'Hear it again')}
      className={`flex ${size === 'core' ? 'size-tap-core' : 'size-tap'} shrink-0 items-center justify-center rounded-full border-2 border-b-4 border-sky-edge bg-sky-soft text-ink transition-colors duration-150 active:translate-y-1 active:border-b-2 ${className}`}
    >
      <Volume2 size={size === 'core' ? 32 : 26} strokeWidth={2} />
    </button>
  )
}
