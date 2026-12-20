import { useCallback } from 'react'
import type { View } from '../App'
import { formatDate } from '../lib/dates'
import { SESSION_TYPE_LABELS } from './labels'
import { useRepo } from './RepoContext'
import { SessionForm } from './SessionForm'
import { useLoad } from './useLoad'

interface Props {
  today: string
  navigate: (view: View) => void
}

/** Start screen: continue today's session if there is one, or start a new one (SPEC 4.1). */
export function HomeScreen({ today, navigate }: Props) {
  const repo = useRepo()
  const load = useCallback(
    async () => ({
      todays: await repo.findSessionsByDate(today),
      all: await repo.listSessions(),
    }),
    [repo, today],
  )
  const { data } = useLoad(load)

  if (!data) return <p>Loading…</p>
  const hasToday = data.todays.length > 0

  return (
    <>
      <h1>SCA Tracker</h1>
      {hasToday && (
        <section aria-labelledby="today-heading">
          <h2 id="today-heading">Today</h2>
          <ul className="plain-list">
            {data.todays.map((s) => (
              <li key={s.id}>
                <button
                  type="button"
                  className="primary wide"
                  onClick={() => navigate({ name: 'session', sessionId: s.id })}
                >
                  Continue {s.name}
                  <span className="sub">{SESSION_TYPE_LABELS[s.type]}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section aria-labelledby="new-session-heading">
        <h2 id="new-session-heading">
          {hasToday
            ? 'Start another session'
            : `Start a session · ${formatDate(today)}`}
        </h2>
        <SessionForm
          today={today}
          sessions={data.all}
          onCreated={(s) => navigate({ name: 'session', sessionId: s.id })}
        />
      </section>
      <button
        type="button"
        className="wide"
        onClick={() => navigate({ name: 'history' })}
      >
        History
      </button>
      <button
        type="button"
        className="wide"
        onClick={() => navigate({ name: 'stats' })}
      >
        Stats
      </button>
      <button
        type="button"
        className="wide"
        onClick={() => navigate({ name: 'events' })}
      >
        Upcoming events
      </button>
      <button
        type="button"
        className="wide"
        onClick={() => navigate({ name: 'settings' })}
      >
        Settings and backup
      </button>
    </>
  )
}
