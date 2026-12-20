import { useCallback, useState, type FormEvent } from 'react'
import type { View } from '../App'
import type { Form, Matchup, MatchupKind, Opponent, Rank } from '../data/types'
import { FORMS, MATCHUP_KINDS, RANKS } from '../data/types'
import { ValidationError, type FieldErrors } from '../data/validate'
import { defaultMyForm, defaultRank, lastOpponentForm } from '../logic/defaults'
import { Field } from './Field'
import {
  FORM_LABELS,
  KIND_LABELS,
  ORDER_OF_PRECEDENCE_URL,
  RANK_LABELS,
} from './labels'
import { useRepo } from './RepoContext'
import { useLoad } from './useLoad'

export interface MatchupPrefill {
  opponent: string
}

interface Props {
  sessionId: string
  prefill?: MatchupPrefill
  navigate: (view: View) => void
}

/** Loads past data for defaults, then shows the form. */
export function MatchupForm(props: Props) {
  const repo = useRepo()
  const load = useCallback(
    async () => ({
      opponents: await repo.listOpponents(),
      matchups: await repo.listAllMatchups(),
    }),
    [repo],
  )
  const { data } = useLoad(load)
  if (!data) return <p>Loading…</p>
  return <MatchupFormInner {...props} {...data} />
}

type InnerProps = Props & { opponents: Opponent[]; matchups: Matchup[] }

/** Start a match-up: only the opponent is needed; the rest defaults (SPEC 4.2). */
function MatchupFormInner({
  sessionId,
  prefill,
  navigate,
  opponents,
  matchups,
}: InnerProps) {
  const repo = useRepo()
  const initialOpponent = prefill?.opponent ?? ''
  const [opponent, setOpponent] = useState(initialOpponent)
  const [rank, setRank] = useState<Rank>(() =>
    defaultRank(opponents, initialOpponent),
  )
  const [myForm, setMyForm] = useState<Form>(() => defaultMyForm(matchups))
  const [opponentForm, setOpponentForm] = useState<Form>(
    () => lastOpponentForm(matchups, initialOpponent) ?? 'single',
  )
  const [kind, setKind] = useState<MatchupKind>('pickup')
  const [errors, setErrors] = useState<FieldErrors>({})

  // When the name matches someone known, fill in their rank and usual form.
  function changeOpponent(value: string) {
    setOpponent(value)
    setRank(defaultRank(opponents, value))
    const form = lastOpponentForm(matchups, value)
    if (form) setOpponentForm(form)
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    try {
      const m = await repo.createMatchup(sessionId, {
        opponent,
        opponentRank: rank,
        myForm,
        opponentForm,
        kind,
      })
      navigate({ name: 'matchup', matchupId: m.id })
    } catch (err) {
      if (err instanceof ValidationError) setErrors(err.fields)
      else throw err
    }
  }

  return (
    <>
      <button
        type="button"
        className="link"
        onClick={() => navigate({ name: 'session', sessionId })}
      >
        ← Session
      </button>
      <h1>New match-up</h1>
      <form onSubmit={submit} noValidate>
        <Field label="Opponent" error={errors.opponent}>
          {({ id, describedBy }) => (
            <>
              <input
                id={id}
                value={opponent}
                onChange={(e) => changeOpponent(e.target.value)}
                list={`${id}-list`}
                autoComplete="off"
                autoFocus={!prefill}
                aria-invalid={!!errors.opponent}
                aria-describedby={describedBy}
              />
              <datalist id={`${id}-list`}>
                {opponents.map((o) => (
                  <option key={o.name} value={o.name} />
                ))}
              </datalist>
            </>
          )}
        </Field>
        <RankField
          value={rank}
          onChange={setRank}
          error={errors.opponentRank}
        />
        <FormSelect
          label="My form"
          value={myForm}
          onChange={setMyForm}
          error={errors.myForm}
        />
        <FormSelect
          label="Their form"
          value={opponentForm}
          onChange={setOpponentForm}
          error={errors.opponentForm}
        />
        <fieldset className="segmented">
          <legend>Kind</legend>
          {MATCHUP_KINDS.map((k) => (
            <label key={k}>
              <input
                type="radio"
                name="kind"
                value={k}
                checked={kind === k}
                onChange={() => setKind(k)}
              />
              {KIND_LABELS[k]}
            </label>
          ))}
        </fieldset>
        <button type="submit" className="primary wide">
          Start match-up
        </button>
      </form>
    </>
  )
}

export function RankField(props: {
  value: Rank
  onChange: (r: Rank) => void
  error?: string
}) {
  return (
    <Field
      label="Their rank"
      error={props.error}
      hint={
        <a href={ORDER_OF_PRECEDENCE_URL} target="_blank" rel="noreferrer">
          Look up in the Order of Precedence
        </a>
      }
    >
      {({ id, describedBy }) => (
        <select
          id={id}
          value={props.value}
          onChange={(e) => props.onChange(e.target.value as Rank)}
          aria-describedby={describedBy}
        >
          {RANKS.map((r) => (
            <option key={r} value={r}>
              {RANK_LABELS[r]}
            </option>
          ))}
        </select>
      )}
    </Field>
  )
}

export function FormSelect(props: {
  label: string
  value: Form
  onChange: (f: Form) => void
  error?: string
}) {
  return (
    <Field label={props.label} error={props.error}>
      {({ id, describedBy }) => (
        <select
          id={id}
          value={props.value}
          onChange={(e) => props.onChange(e.target.value as Form)}
          aria-describedby={describedBy}
        >
          {FORMS.map((f) => (
            <option key={f} value={f}>
              {FORM_LABELS[f]}
            </option>
          ))}
        </select>
      )}
    </Field>
  )
}
