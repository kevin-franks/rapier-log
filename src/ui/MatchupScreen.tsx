import { useCallback, useRef, useState, type FormEvent } from 'react'
import type { View } from '../App'
import type {
  Form,
  Matchup,
  MatchupKind,
  Rank,
  TallyField,
} from '../data/types'
import { MATCHUP_KINDS, TALLY_FIELDS } from '../data/types'
import { isTally, ValidationError, type FieldErrors } from '../data/validate'
import { totalFights } from '../logic/defaults'
import { Field } from './Field'
import { FORM_LABELS, KIND_LABELS, TALLY_LABELS } from './labels'
import { FormSelect, RankField } from './MatchupForm'
import { useRepo } from './RepoContext'
import { useLoad } from './useLoad'

interface Props {
  matchupId: string
  navigate: (view: View) => void
}

/** The tally screen: one tap per fight, saved immediately (SPEC 4.2). */
export function MatchupScreen({ matchupId, navigate }: Props) {
  const repo = useRepo()
  // null = not found (e.g. deleted); undefined = still loading.
  const load = useCallback(
    async () => (await repo.getMatchup(matchupId)) ?? null,
    [repo, matchupId],
  )
  const { data: matchup, setData: setMatchup } = useLoad(load)
  // Taps are queued so each write finishes before the next starts; the screen
  // then always shows the result of the latest tap, even when tapping fast.
  const queue = useRef<Promise<unknown>>(Promise.resolve())
  function enqueue(op: () => Promise<Matchup>) {
    const next = queue.current.then(op).then((updated) => {
      setMatchup(updated)
      return updated
    })
    queue.current = next.catch(() => {})
    return next
  }

  if (matchup === undefined) return <p>Loading…</p>
  if (matchup === null) {
    return (
      <>
        <p role="alert">That match-up no longer exists.</p>
        <button type="button" onClick={() => navigate({ name: 'home' })}>
          Home
        </button>
      </>
    )
  }
  const m = matchup
  const toSession = () => navigate({ name: 'session', sessionId: m.sessionId })

  async function changeRank(rank: Rank) {
    await enqueue(() => repo.updateMatchup(m.id, { opponentRank: rank }))
    // Only the latest match-up against someone says who they are today; editing
    // an older one (e.g. from history) must not rewrite their current rank.
    if (await isLatestAgainstOpponent(m))
      await repo.setOpponentRank(m.opponent, rank)
  }

  async function isLatestAgainstOpponent(target: Matchup) {
    const name = target.opponent.toLowerCase()
    const latest = (await repo.listAllMatchups())
      .filter((x) => x.opponent.toLowerCase() === name)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]
    return latest?.id === target.id
  }

  async function remove() {
    if (
      !window.confirm(
        `Delete this match-up against ${m.opponent}? This can't be undone.`,
      )
    )
      return
    await repo.deleteMatchup(m.id)
    toSession()
  }

  return (
    <>
      <button type="button" className="link" onClick={toSession}>
        ← Session
      </button>
      <h1>{m.opponent}</h1>
      <p className="meta">
        {FORM_LABELS[m.myForm]} vs {FORM_LABELS[m.opponentForm]} ·{' '}
        {KIND_LABELS[m.kind]} · {totalFights(m)} fights
      </p>
      <MatchupDetails
        matchup={m}
        onSave={async (patch) => {
          const updated = await enqueue(() => repo.updateMatchup(m.id, patch))
          // A corrected name should show up in autocomplete next time.
          if (!(await repo.getOpponent(updated.opponent))) {
            await repo.setOpponentRank(updated.opponent, updated.opponentRank)
          }
        }}
      />

      <div className="tallies">
        {TALLY_FIELDS.map((field) => (
          <TallyRow
            key={field}
            field={field}
            value={m[field]}
            onAdd={(delta) =>
              enqueue(() => repo.adjustTally(m.id, field, delta))
            }
            onSet={(value) => enqueue(() => repo.setTally(m.id, field, value))}
          />
        ))}
      </div>

      <div className="actions">
        <button
          type="button"
          className="wide"
          onClick={() =>
            navigate({
              name: 'new-matchup',
              sessionId: m.sessionId,
              prefill: { opponent: m.opponent },
            })
          }
        >
          Same opponent, new forms
        </button>
        <button
          type="button"
          className="primary wide"
          onClick={() =>
            navigate({ name: 'new-matchup', sessionId: m.sessionId })
          }
        >
          Next opponent
        </button>
      </div>

      <RankField value={m.opponentRank} onChange={changeRank} />
      <NoteField
        label="What worked"
        value={m.worked}
        onSave={(v) => enqueue(() => repo.updateMatchup(m.id, { worked: v }))}
      />
      <NoteField
        label="What didn't"
        value={m.didnt}
        onSave={(v) => enqueue(() => repo.updateMatchup(m.id, { didnt: v }))}
      />
      <NoteField
        label="Notes"
        rows={3}
        value={m.notes}
        onSave={(v) => enqueue(() => repo.updateMatchup(m.id, { notes: v }))}
      />

      <button type="button" className="danger" onClick={remove}>
        Delete match-up
      </button>
    </>
  )
}

function TallyRow(props: {
  field: TallyField
  value: number
  onAdd: (delta: number) => void
  onSet: (value: number) => void
}) {
  const { short, one, many } = TALLY_LABELS[props.field]
  // Local draft so typing "1" then "2" doesn't save 1 first; saved on blur/Enter.
  const [draft, setDraft] = useState<string | undefined>(undefined)

  function commit() {
    if (draft === undefined) return
    const n = Number(draft)
    if (draft.trim() !== '' && isTally(n) && n !== props.value) props.onSet(n)
    setDraft(undefined)
  }

  return (
    <div className={`tally tally-${props.field}`}>
      <button
        type="button"
        className="tally-add"
        aria-label={`Add a ${one}`}
        onClick={() => props.onAdd(1)}
      >
        +{short}
      </button>
      <input
        className="tally-count"
        type="number"
        inputMode="numeric"
        min={0}
        step={1}
        aria-label={many}
        value={draft ?? String(props.value)}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && commit()}
      />
      <button
        type="button"
        className="tally-remove"
        aria-label={`Remove a ${one}`}
        disabled={props.value === 0}
        onClick={() => props.onAdd(-1)}
      >
        −
      </button>
    </div>
  )
}

function NoteField(props: {
  label: string
  value?: string
  rows?: number
  onSave: (value: string) => void
}) {
  const [draft, setDraft] = useState<string | undefined>(undefined)
  return (
    <Field label={props.label}>
      {({ id }) => (
        <textarea
          id={id}
          rows={props.rows ?? 2}
          value={draft ?? props.value ?? ''}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => {
            if (draft !== undefined && draft !== (props.value ?? ''))
              props.onSave(draft)
            setDraft(undefined)
          }}
        />
      )}
    </Field>
  )
}

type DetailsPatch = {
  opponent: string
  myForm: Form
  opponentForm: Form
  kind: MatchupKind
}

/** "Edit details": fix the opponent's name, forms or kind after the fact (SPEC 4.3). */
function MatchupDetails(props: {
  matchup: Matchup
  onSave: (patch: DetailsPatch) => Promise<void>
}) {
  const { matchup } = props
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState<DetailsPatch>(matchup)
  const [errors, setErrors] = useState<FieldErrors>({})

  if (!editing) {
    return (
      <button
        type="button"
        className="link"
        onClick={() => {
          setDraft(matchup)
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
      await props.onSave({
        opponent: draft.opponent,
        myForm: draft.myForm,
        opponentForm: draft.opponentForm,
        kind: draft.kind,
      })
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
      <Field label="Opponent" error={errors.opponent}>
        {({ id, describedBy }) => (
          <input
            id={id}
            value={draft.opponent}
            onChange={(e) => setDraft({ ...draft, opponent: e.target.value })}
            aria-invalid={!!errors.opponent}
            aria-describedby={describedBy}
          />
        )}
      </Field>
      <FormSelect
        label="My form"
        value={draft.myForm}
        onChange={(myForm) => setDraft({ ...draft, myForm })}
      />
      <FormSelect
        label="Their form"
        value={draft.opponentForm}
        onChange={(opponentForm) => setDraft({ ...draft, opponentForm })}
      />
      <fieldset className="segmented">
        <legend>Kind</legend>
        {MATCHUP_KINDS.map((k) => (
          <label key={k}>
            <input
              type="radio"
              name="edit-kind"
              value={k}
              checked={draft.kind === k}
              onChange={() => setDraft({ ...draft, kind: k })}
            />
            {KIND_LABELS[k]}
          </label>
        ))}
      </fieldset>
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
