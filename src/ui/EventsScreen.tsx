import type { View } from '../App'
import { royalsLabel, upcomingEvents } from '../logic/calendar'
import { formatDateRange } from '../lib/dates'
import { useEvents } from './EventsContext'

interface Props {
  today: string
  navigate: (view: View) => void
}

/** Upcoming kingdom events from the vault calendar (SPEC 4.5). */
export function EventsScreen({ today, navigate }: Props) {
  const events = upcomingEvents(useEvents(), today)

  return (
    <>
      <button
        type="button"
        className="link"
        onClick={() => navigate({ name: 'home' })}
      >
        ← Home
      </button>
      <h1>Upcoming events</h1>
      <p className="meta">
        From the Atlantia calendar in your notes. Run{' '}
        <code>npm run events</code> after changing it.
      </p>
      {events.length === 0 ? (
        <p>No upcoming events in the calendar.</p>
      ) : (
        <ul className="plain-list event-list" aria-label="Upcoming events">
          {events.map((e) => {
            const now = e.start <= today && today <= e.end
            return (
              <li key={`${e.start}-${e.name}`} className="event">
                <div className="event-date">
                  {formatDateRange(e.start, e.end)}
                  {now && <span className="badge now"> happening now</span>}
                </div>
                <div className="event-name">{e.name}</div>
                {e.location && <div className="sub">{e.location}</div>}
                {e.royals && (
                  <div className="sub">Royals: {royalsLabel(e.royals)}</div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}
