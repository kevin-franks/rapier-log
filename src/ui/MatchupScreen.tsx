import { useCallback, useRef, useState } from 'react'
import type { View } from '../App'
import type { Matchup, Rank, TallyField } from '../data/types'
import { TALLY_FIELDS } from '../data/types'
import { isTally } from '../data/validate'
import { totalFights } from '../logic/defaults'
import { Field } from './Field'
import { FORM_LABELS, KIND_LABELS, TALLY_LABELS } from './labels'
import { RankField } from './MatchupForm'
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
    const next = queue.current.then(op).then(setMatchup)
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
    // This match-up is happening now, so its rank is also the opponent's current rank.
    await enqueue(() => repo.updateMatchup(m.id, { opponentRank: rank }))
    await repo.setOpponentRank(m.opponent, rank)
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
