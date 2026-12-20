import { useState, type FormEvent } from 'react'
import type { Session, SessionType } from '../data/types'
import { SESSION_TYPES } from '../data/types'
import { ValidationError, type FieldErrors } from '../data/validate'
import {
  defaultSessionType,
  eventNameSuggestions,
  pastSessionNames,
} from '../logic/defaults'
import { useEvents } from './EventsContext'
import { Field } from './Field'
import { SESSION_TYPE_LABELS } from './labels'
import { useRepo } from './RepoContext'

interface Props {
  today: string
  sessions: readonly Session[]
  onCreated: (session: Session) => void
}

/** New session: only the name is needed; date and type have defaults (SPEC 4.1). */
export function SessionForm({ today, sessions, onCreated }: Props) {
  const repo = useRepo()
  const [date, setDate] = useState(today)
  const [type, setType] = useState<SessionType>(() =>
    defaultSessionType(sessions),
  )
  const [name, setName] = useState('')
  const [notes, setNotes] = useState('')
  const [errors, setErrors] = useState<FieldErrors>({})

  const events = useEvents()
  const suggestions =
    type === 'event'
      ? eventNameSuggestions(sessions, events, today)
      : pastSessionNames(sessions, type)

  async function submit(e: FormEvent) {
    e.preventDefault()
    try {
      onCreated(await repo.createSession({ date, type, name, notes }))
    } catch (err) {
      if (err instanceof ValidationError) setErrors(err.fields)
      else throw err
    }
  }

  return (
    <form onSubmit={submit} noValidate>
      <fieldset className="segmented">
        <legend>Type</legend>
        {SESSION_TYPES.map((t) => (
          <label key={t}>
            <input
              type="radio"
              name="session-type"
              value={t}
              checked={type === t}
              onChange={() => setType(t)}
            />
            {SESSION_TYPE_LABELS[t]}
          </label>
        ))}
      </fieldset>
      <Field
        label={type === 'event' ? 'Event name' : 'Practice location'}
        error={errors.name}
      >
        {({ id, describedBy }) => (
          <>
            <input
              id={id}
              value={name}
              onChange={(e) => setName(e.target.value)}
              list={`${id}-list`}
              autoComplete="off"
              aria-invalid={!!errors.name}
              aria-describedby={describedBy}
            />
            <datalist id={`${id}-list`}>
              {suggestions.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          </>
        )}
      </Field>
      <Field label="Date" error={errors.date}>
        {({ id, describedBy }) => (
          <input
            id={id}
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            aria-invalid={!!errors.date}
            aria-describedby={describedBy}
          />
        )}
      </Field>
      <Field label="Notes (optional)">
        {({ id }) => (
          <textarea
            id={id}
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        )}
      </Field>
      <button type="submit" className="primary wide">
        Start session
      </button>
    </form>
  )
}
