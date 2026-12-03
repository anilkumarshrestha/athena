import type { UiLang } from '../ui'

// The public pages' top bar (landing, invest): logo home, the Invest link, the language switch.
// On a phone the link and switch wrap under the logo, right-aligned.
export function SiteHeader({ lang, onLang, page }: { lang: UiLang; onLang: (l: UiLang) => void; page?: 'invest' }) {
  return (
    <header className="mb-10 flex flex-wrap items-center gap-x-3 gap-y-2">
      <a href="/welcome" className="flex items-center gap-3 rounded-md text-ink no-underline">
        <svg viewBox="0 0 32 32" className="size-10" aria-hidden>
          <path d="M8 25 16 6l8 19M11.5 18h9" fill="none" className="stroke-crimson" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span className="text-child-title font-semibold">Athena</span>
      </a>
      <nav aria-label={lang === 'ne' ? 'मुख्य' : 'Main'} className="ml-auto flex items-center gap-2">
        {/* current page: weight + underline, not colour alone */}
        <a href="/invest" aria-current={page === 'invest' ? 'page' : undefined}
          className={`flex min-h-10 items-center rounded-full px-4 text-body ${page === 'invest' ? 'font-semibold text-ink underline underline-offset-4' : 'text-ink-2 hover:bg-paper-sunken'}`}>
          {lang === 'ne' ? 'लगानी' : 'Invest'}
        </a>
        {/* pill inside a pill: both fully rounded, so the curves nest at any padding */}
        <div role="group" aria-label="Language" className="flex rounded-full border border-line-strong bg-card p-1">
          {(['en', 'ne'] as const).map((l) => (
            <button key={l} type="button" aria-pressed={lang === l} onClick={() => onLang(l)}
              className={`min-h-10 rounded-full px-4 text-body ${l === 'ne' ? 'font-story-ne' : ''} ${lang === l ? 'bg-primary-soft font-semibold text-primary' : 'text-ink-2 hover:bg-paper-sunken'}`}>
              {l === 'en' ? 'English' : 'नेपाली'}
            </button>
          ))}
        </div>
      </nav>
    </header>
  )
}
