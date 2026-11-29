import { Lock } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { bi } from '../ui'

// Grown-up question (like Duolingo ABC's parent gate): four numbers spelled out in English
// capitals ("ONE, THREE, FOUR, FOUR"), typed as digits (1344). A child learning to read (4-10) can
// not do it yet; a grown-up can in seconds. Before the parent view, teacher view, story review.
// Child-proofing, not security: the server's family check keeps families apart
// (athena/family.py). Remembered for 10 minutes in this tab, except `always` gates (changing
// reader from the child view), which ask every time so a child can't hop onto a sibling's profile.

const KEY = 'athena.grownup'
const TTL_MS = 10 * 60 * 1000

export function grownUpOk(): boolean {
  try {
    return Date.now() - Number(sessionStorage.getItem(KEY) ?? 0) < TTL_MS
  } catch {
    return false
  }
}

function remember() {
  try {
    sessionStorage.setItem(KEY, String(Date.now()))
  } catch {
    /* private mode: ask again next time */
  }
}

// A grown-up who just used the grown-ups page and goes back to "change reader" is not asked
// again: one pass, only while their 10 minutes last.
let passOnce = false
export function passNextGate(): void {
  passOnce = true
}

/** The grown-up is already here (the landing page, just set up): no gate before /switch. */
export function grownUpHere(): void {
  remember()
  passOnce = true
}

const WORDS = ['ZERO', 'ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE']
const newCode = () => Array.from({ length: 4 }, () => Math.floor(Math.random() * 10))

export function ParentGate({ children, onBack, always = false, art }: { children: ReactNode; onBack: () => void; always?: boolean; art?: ReactNode }) {
  const [ok, setOk] = useState(() => grownUpOk() && (passOnce || !always))
  useEffect(() => {
    passOnce = false // spent on this gate (read in the initializer, which StrictMode runs twice)
  }, [])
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
            aria-label="The four numbers as digits" autoFocus placeholder="····"
            className="min-h-14 w-36 rounded-lg border-2 border-line-strong bg-card px-3 text-center font-mono text-stat focus-visible:border-primary" />
          <button type="submit" className="min-h-14 rounded-md bg-primary px-5 text-body font-bold text-on-primary">OK</button>
        </form>
        {miss && <p className="m-0 text-small text-ink-3">{bi('मिलेन। नयाँ अङ्कहरू यी हुन्।', 'Not quite. Here are new numbers.')}</p>}
        <button type="button" onClick={onBack} className="min-h-10 text-body text-ink-3 underline underline-offset-4">{bi('पछाडि', 'Back')}</button>
      </section>
    </main>
  )
}
