import { useCallback, useState, type FormEvent } from 'react'
import type { View } from '../App'
import { SESSION_TYPES, type Session, type SessionInput } from '../data/types'
import { ValidationError, type FieldErrors } from '../data/validate'
import { formatDate } from '../lib/dates'
import { totalFights } from '../logic/defaults'
import { Field } from './Field'
import { FORM_LABELS, SESSION_TYPE_LABELS } from './labels'
import { useRepo } from './RepoContext'
import { useLoad } from './useLoad'

interface Props {
  sessionId: string
  /** Where "back" goes: history if opened from there, else home. */
  from?: 'history'
  navigate: (view: View) => void
}

/** One practice or event day: notes, its match-ups, and adding more (SPEC 4.1, 4.2). */
export function SessionScreen({ sessionId, from, navigate }: Props) {
  const repo = useRepo()
  const load = useCallback(
    async () => ({
      session: await repo.getSession(sessionId),
      matchups: await repo.listMatchups(sessionId),
    }),
    [repo, sessionId],
  )
  const { data, reload } = useLoad(load)
  const back = () =>
    navigate(from === 'history' ? { name: 'history' } : { name: 'home' })
  const [notes, setNotes] = useState<string | undefined>(undefined)
  const [saved, setSaved] = useState(false)

  if (!data) return <p>Loading…</p>
  const { session, matchups } = data
  if (!session) {
    return (
      <>
        <p role="alert">That session no longer exists.</p>
        <button type="button" onClick={() => navigate({ name: 'home' })}>
          Home
        </button>
      </>
    )
  }

  const notesValue = notes ?? session.notes ?? ''

  async function saveNotes() {
    if (notes === undefined || notes === (session?.notes ?? '')) return
    await repo.updateSession(sessionId, { notes })
    setSaved(true)
  }

  async function deleteSession() {
    const count = matchups.length
    const message =
      count > 0
        ? `Delete this session and its ${count} match-up${count === 1 ? '' : 's'}? This can't be undone.`
        : "Delete this session? This can't be undone."
    if (!window.confirm(message)) return
    await repo.deleteSession(sessionId)
    back()
  }

  const totals = matchups.reduce(
    (t, m) => ({
      wins: t.wins + m.wins,
      losses: t.losses + m.losses,
      doubles: t.doubles + m.doubles,
    }),
    { wins: 0, losses: 0, doubles: 0 },
  )

  return (
    <>
      <button type="button" className="link" onClick={back}>
        ← {from === 'history' ? 'History' : 'Home'}
      </button>
      <h1>{session.name}</h1>
      <p className="meta">
        {SESSION_TYPE_LABELS[session.type]} · {formatDate(session.date)} ·{' '}
        {totalFights(totals)} fights ({totals.wins}-{totals.losses}-
        {totals.doubles})
      </p>
      <SessionDetails
        session={session}
        onSave={async (patch) => {
          await repo.updateSession(sessionId, patch)
          await reload()
        }}
      />

      <button
        type="button"
        className="primary wide"
        onClick={() => navigate({ name: 'new-matchup', sessionId })}
      >
        Add match-up
      </button>

      <section aria-labelledby="matchups-heading">
        <h2 id="matchups-heading">Match-ups</h2>
        {matchups.length === 0 ? (
          <p className="meta">No match-ups yet.</p>
        ) : (
          <ul className="plain-list">
            {matchups.map((m) => (
              <li key={m.id}>
                <button
                  type="button"
                  className="row"
                  onClick={() => navigate({ name: 'matchup', matchupId: m.id })}
                >
                  <span className="row-main">
                    {m.opponent}
                    <span className="sub">
                      {FORM_LABELS[m.myForm]} vs {FORM_LABELS[m.opponentForm]}
                    </span>
                  </span>
                  {totalFights(m) === 0 ? (
                    <span className="flag">No fights yet</span>
                  ) : (
                    <span className="score">
                      {m.wins}-{m.losses}-{m.doubles}
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <Field label="Session notes" hint={saved ? 'Saved' : undefined}>
        {({ id }) => (
          <textarea
            id={id}
            rows={3}
            value={notesValue}
            onChange={(e) => {
              setNotes(e.target.value)
              setSaved(false)
            }}
            onBlur={saveNotes}
          />
        )}
      </Field>

      <button type="button" className="danger" onClick={deleteSession}>
        Delete session
      </button>
    </>
  )
}

type SessionPatch = Pick<SessionInput, 'name' | 'date' | 'type'>

/** "Edit details": fix a session's name, date or type after the fact (SPEC 4.3). */
function SessionDetails(props: {
  session: Session
  onSave: (patch: SessionPatch) => Promise<void>
}) {
  const { session } = props
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState<SessionPatch>(session)
  const [errors, setErrors] = useState<FieldErrors>({})

  if (!editing) {
    return (
      <button
        type="button"
        className="link"
        onClick={() => {
          setDraft({
            name: session.name,
            date: session.date,
            type: session.type,
          })
          setErrors({})
          setEditing(true)
        }}
      >
        Edit details
      </button>
    )
  }

  async function save(e: FormEvent) {
    e.preventDefault()
    try {
      await props.onSave(draft)
      setEditing(false)
    } catch (err) {
      if (err instanceof ValidationError) setErrors(err.fields)
      else throw err
    }
  }

  return (
    <form
      className="edit-box"
      onSubmit={save}
      noValidate
      aria-label="Edit details"
    >
      <fieldset className="segmented">
        <legend>Type</legend>
        {SESSION_TYPES.map((t) => (
          <label key={t}>
            <input
              type="radio"
              name="edit-session-type"
              value={t}
              checked={draft.type === t}
              onChange={() => setDraft({ ...draft, type: t })}
            />
            {SESSION_TYPE_LABELS[t]}
          </label>
        ))}
      </fieldset>
      <Field label="Name" error={errors.name}>
        {({ id, describedBy }) => (
          <input
            id={id}
            value={draft.name}
            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
            aria-invalid={!!errors.name}
            aria-describedby={describedBy}
          />
        )}
      </Field>
      <Field label="Date" error={errors.date}>
        {({ id, describedBy }) => (
          <input
            id={id}
            type="date"
            value={draft.date}
            onChange={(e) => setDraft({ ...draft, date: e.target.value })}
            aria-invalid={!!errors.date}
            aria-describedby={describedBy}
          />
        )}
      </Field>
      <div className="button-row">
        <button type="submit" className="primary">
          Save
        </button>
        <button type="button" onClick={() => setEditing(false)}>
          Cancel
        </button>
      </div>
    </form>
  )
}
