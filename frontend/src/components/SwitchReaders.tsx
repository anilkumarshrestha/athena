import { Lock, Plus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api, type Learner } from '../api'
import { accentOf, lastLearner } from '../learner'

// §6.20 Change-reader art, on the grown-up gate before /switch: the child reading now (tile tilted
// left), a dashed arc with a small lock, and who could read next (tile tilted right): one sibling's
// picture, up to three overlapping, or a dashed "+" when there is no one else yet. Static: decoration.

type Face = { id: string; avatarUrl: string }

function Avatar({ face, className = '' }: { face: Face; className?: string }) {
  return (
    <span className={`block overflow-hidden rounded-full border-4 bg-card ${accentOf(face.id).ring} ${className}`}>
      <img src={face.avatarUrl} alt="" className="size-full object-cover" onError={(e) => (e.currentTarget.style.visibility = 'hidden')} />
    </span>
  )
}

export function SwitchReaders({ from, to }: { from: Face; to: Face[] }) {
  const next = to.slice(0, 3)
  return (
    <div className="flex items-center justify-center gap-1 sm:gap-2" aria-hidden="true">
      <div className="flex size-24 shrink-0 -rotate-6 sm:size-28 items-center justify-center rounded-lg border-2 border-line bg-paper-sunken">
        <Avatar face={from} className="size-16 sm:size-20" />
      </div>

      <div className="relative w-14 shrink-0 self-start pt-4 sm:w-28">
        <svg viewBox="0 0 112 32" className="w-full" fill="none">
          <path d="M4 28 Q56 -8 108 28" className="stroke-line-strong" strokeWidth="3" strokeLinecap="round" strokeDasharray="8 8" />
        </svg>
        <span className="absolute left-1/2 top-2 flex size-8 -translate-x-1/2 items-center justify-center rounded-full border border-line bg-card text-ink-2">
          <Lock size={16} />
        </span>
      </div>

      <div className="flex size-24 shrink-0 rotate-6 sm:size-28 items-center justify-center rounded-lg border-2 border-line bg-paper-sunken">
        {next.length === 0 ? (
          <span className="flex size-16 items-center justify-center rounded-full border-2 border-dashed sm:size-20 border-line-strong text-ink-3">
            <Plus size={32} />
          </span>
        ) : next.length === 1 ? (
          <Avatar face={next[0]} className="size-16 sm:size-20" />
        ) : (
          <span className="flex -space-x-6">
            {next.map((f) => <Avatar key={f.id} face={f} className="size-10 sm:size-12" />)}
          </span>
        )}
      </div>
    </div>
  )
}

const face = (l: Learner): Face => ({ id: l.id, avatarUrl: l.avatar_url })

/** The art for this device: the last child here, and the others in the family. Nothing until loaded. */
export function SwitchReadersHere() {
  const [faces, setFaces] = useState<{ from: Face; to: Face[] } | null>(null)
  useEffect(() => {
    api.learners().then((ls) => {
      const now = ls.find((l) => l.id === lastLearner())
      if (now) setFaces({ from: face(now), to: ls.filter((l) => l !== now).map(face) })
    }).catch(() => {})
  }, [])
  return faces ? <SwitchReaders {...faces} /> : <Lock size={40} className="text-ink-2" />
}
