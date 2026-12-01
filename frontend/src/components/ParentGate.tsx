import { Lock } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { bi } from '../ui'

// Grown-up question (like Duolingo ABC's parent gate): four numbers spelled out in English
// capitals ("ONE, THREE, FOUR, FOUR"), typed as digits (1344). A child learning to read (4-10) can
// not do it yet; a grown-up can in seconds. Before the parent view, teacher view, story review.
// Child-proofing, not security: the server's family check keeps families apart
// (athena/family.py). Not remembered for any time (user 2026-11-30): once answered, the grown-up
// pages stay open only until a child's screen shows (App calls leaveGrownUps); the next way in
// from a child's screen asks again. Moving between grown-up pages never asks twice.

const KEY = 'athena.grownup'

export function grownUpOk(): boolean {
  try {
    return sessionStorage.getItem(KEY) === 'in'
  } catch {
    return false
  }
}

function remember() {
  try {
    sessionStorage.setItem(KEY, 'in')
  } catch {
    /* private mode: asked on every grown-up page */
  }
}

/** A child's screen is showing: the grown-up pages are closed again. */
export function leaveGrownUps(): void {
  try {
    sessionStorage.removeItem(KEY)
  } catch {
    /* nothing remembered anyway */
  }
}

/** The grown-up is already here (the landing page, just set up): no gate before /switch. */
export function grownUpHere(): void {
  remember()
}

const WORDS = ['ZERO', 'ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE']
const newCode = () => Array.from({ length: 4 }, () => Math.floor(Math.random() * 10))

export function ParentGate({ children, onBack, art }: { children: ReactNode; onBack: () => void; art?: ReactNode }) {
  const [ok, setOk] = useState(grownUpOk)
  const [code, setCode] = useState(newCode)
  const [value, setValue] = useState('')
  const [miss, setMiss] = useState(false)

  if (ok) return <>{children}</>

  const check = () => {
    if (value === code.join('')) {
      remember()
      setOk(true)
    } else {
      setMiss(true)
      setValue('')
      setCode(newCode()) // new numbers, no hint
    }
  }

  return (
    <main className="mx-auto box-content max-w-story px-4 py-12 font-ui md:px-8">
      <section className="flex flex-col items-center gap-4 rounded-md border border-line bg-card p-8 text-center">
        {art ?? <Lock size={40} className="text-ink-2" />}
        <h1 className="m-0 text-h2 font-semibold">{bi("ठूला मान्छेका लागि", "For grown-ups")}</h1>
        <p className="m-0 text-body text-ink-2">{bi('अगाडि बढ्न, यी सङ्ख्याहरू अङ्कमा लेख्नुहोस्:', 'To continue, type these numbers as digits:')}</p>
        <p className="m-0 text-h2 font-bold tracking-wide">{code.map((d) => WORDS[d]).join(', ')}</p>
        <form onSubmit={(e) => (e.preventDefault(), check())} className="flex gap-2">
          <input value={value} onChange={(e) => setValue(e.target.value.replace(/\D/g, '').slice(0, 4))} inputMode="numeric"
            aria-label={bi('चारवटा सङ्ख्या अङ्कमा', 'The four numbers as digits')} autoFocus placeholder="····"
            className="min-h-14 w-36 rounded-lg border-2 border-line-strong bg-card px-3 text-center font-mono text-stat focus-visible:border-primary" />
          <button type="submit" className="min-h-14 rounded-md bg-primary px-5 text-body font-bold text-on-primary">OK</button>
        </form>
        {miss && <p className="m-0 text-small text-ink-3">{bi('मिलेन। नयाँ अङ्कहरू यी हुन्।', 'Not quite. Here are new numbers.')}</p>}
        <button type="button" onClick={onBack} className="min-h-10 text-body text-ink-3 underline underline-offset-4">{bi('पछाडि', 'Back')}</button>
      </section>
    </main>
  )
}
