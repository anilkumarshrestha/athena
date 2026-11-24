import { api } from './api'
import { loadGis } from './components/GoogleButton'

// The reading plan straight into the parent's Google Calendar. The browser asks Google for a
// short-lived token with only the calendar.events scope, on the parent's tap (a popup), and writes
// the event itself: the token never reaches our server. The event id is stable per child, so
// adding again after changing the plan updates the one event instead of making a copy.

const SCOPE = 'https://www.googleapis.com/auth/calendar.events'
const EVENTS = 'https://www.googleapis.com/calendar/v3/calendars/primary/events'

/** Load Google's script early, so the tap opens the consent popup without a popup blocker. */
export const preloadGoogle = () => loadGis().catch(() => {})

function token(clientId: string, email: string | null): Promise<string> {
  return loadGis().then(
    (g) =>
      new Promise<string>((resolve, reject) => {
        g.accounts.oauth2
          .initTokenClient({
            client_id: clientId,
            scope: SCOPE,
            ...(email ? { login_hint: email } : {}),
            callback: (r: { access_token?: string; error?: string }) =>
              r.access_token ? resolve(r.access_token) : reject(new Error(r.error ?? 'no token')),
            error_callback: (e: { type?: string }) => reject(new Error(e.type ?? 'popup')),
          })
          .requestAccessToken()
      }),
  )
}

/** Add (or update) the plan in the parent's primary Google Calendar; returns the event's link. */
export async function addPlanToGoogle(learnerId: string, clientId: string, email: string | null): Promise<string | null> {
  const [access, ev] = await Promise.all([token(clientId, email), api.planEvent(learnerId)])
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const body = JSON.stringify({
    id: ev.id,
    status: 'confirmed', // brings it back if the parent deleted it earlier
    summary: ev.summary,
    description: ev.description,
    start: { dateTime: ev.start, timeZone },
    end: { dateTime: ev.end, timeZone },
    recurrence: ev.recurrence,
    reminders: { useDefault: false, overrides: [{ method: 'popup', minutes: 0 }] },
  })
  const headers = { authorization: `Bearer ${access}`, 'content-type': 'application/json' }
  let res = await fetch(EVENTS, { method: 'POST', headers, body })
  if (res.status === 409) res = await fetch(`${EVENTS}/${ev.id}`, { method: 'PUT', headers, body }) // added before
  if (!res.ok) throw new Error(`calendar ${res.status}`)
  return ((await res.json()) as { htmlLink?: string }).htmlLink ?? null
}
