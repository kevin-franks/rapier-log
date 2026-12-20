import { useCallback, useState } from 'react'
import type { View } from '../App'
import {
  FORMS,
  MATCHUP_KINDS,
  RANKS,
  SESSION_TYPES,
  type Form,
  type MatchupKind,
  type Rank,
  type SessionType,
} from '../data/types'
import { formatDate } from '../lib/dates'
import { totalFights } from '../logic/defaults'
import {
  buildHistory,
  hasMatchupFilter,
  isFilterEmpty,
  opponentNames,
  sumTallies,
  type HistoryEntry,
  type HistoryFilter,
} from '../logic/history'
import { Field } from './Field'
import {
  FORM_LABELS,
  KIND_LABELS,
  RANK_LABELS,
  SESSION_TYPE_LABELS,
} from './labels'
import { useRepo } from './RepoContext'
import { useLoad } from './useLoad'

interface Props {
  filter: HistoryFilter
  onFilterChange: (filter: HistoryFilter) => void
  navigate: (view: View) => void
}

/** Past sessions, newest first, with filters (SPEC 4.3). */
export function HistoryScreen({ filter, onFilterChange, navigate }: Props) {
  const repo = useRepo()
  const load = useCallback(
    async () => ({
      sessions: await repo.listSessions(),
      matchups: await repo.listAllMatchups(),
    }),
    [repo],
  )
  const { data } = useLoad(load)
  if (!data) return <p>Loading…</p>

  const entries = buildHistory(data.sessions, data.matchups, filter)
  const totals = sumTallies(entries.map((e) => e.totals))
  // With a match-up filter on, open every session so the matches are visible.
  const expandAll = hasMatchupFilter(filter)

  return (
    <>
      <button
        type="button"
        className="link"
        onClick={() => navigate({ name: 'home' })}
      >
        ← Home
      </button>
      <h1>History</h1>

      <Filters
        filter={filter}
        onChange={onFilterChange}
        opponents={opponentNames(data.matchups)}
      />

      <p className="meta" aria-live="polite">
        {entries.length} session{entries.length === 1 ? '' : 's'} ·{' '}
        {totalFights(totals)} fights ({totals.wins}-{totals.losses}-
        {totals.doubles})
      </p>

      {entries.length === 0 ? (
        <p>
          {isFilterEmpty(filter)
            ? 'No sessions yet.'
            : 'No sessions match these filters.'}
        </p>
      ) : (
        <ul className="plain-list" aria-label="Sessions">
          {entries.map((entry) => (
            <SessionRow
              // Remount when auto-expand flips, so rows open/close to match the filter.
              key={`${entry.session.id}-${expandAll}`}
              entry={entry}
              defaultOpen={expandAll}
              navigate={navigate}
            />
          ))}
        </ul>
      )}
    </>
  )
}

function SessionRow({
  entry,
  defaultOpen,
  navigate,
}: {
  entry: HistoryEntry
  defaultOpen: boolean
  navigate: (view: View) => void
}) {
  const [open, setOpen] = useState(defaultOpen)
  const { session, matchups, totals } = entry
  const listId = `matchups-${session.id}`

  return (
    <li className="history-item">
      <div className="history-session">
        <button
          type="button"
          className="row"
          onClick={() =>
            navigate({
              name: 'session',
              sessionId: session.id,
              from: 'history',
            })
          }
        >
          <span className="row-main">
            {session.name}
            <span className="sub">
              {formatDate(session.date)} · {SESSION_TYPE_LABELS[session.type]}
            </span>
          </span>
          <span className="score">
            {totals.wins}-{totals.losses}-{totals.doubles}
          </span>
        </button>
        {matchups.length > 0 && (
          <button
            type="button"
            className="expand"
            aria-expanded={open}
            aria-controls={listId}
            aria-label={`${open ? 'Hide' : 'Show'} match-ups for ${session.name}`}
            onClick={() => setOpen(!open)}
          >
            {open ? '▴' : '▾'} {matchups.length}
          </button>
        )}
      </div>
      {open && (
        <ul id={listId} className="plain-list nested">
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
                    {m.kind === 'tournament' ? ' · Tournament' : ''}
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
    </li>
  )
}

function Filters({
  filter,
  onChange,
  opponents,
}: {
  filter: HistoryFilter
  onChange: (f: HistoryFilter) => void
  opponents: string[]
}) {
  // Set one key; an empty value removes it ("any").
  const set = <K extends keyof HistoryFilter>(key: K, value: string) => {
    const next = { ...filter }
    if (value) next[key] = value as HistoryFilter[K]
    else delete next[key]
    onChange(next)
  }
  const active = Object.keys(filter).length

  return (
    <details className="filters" open={active > 0}>
      <summary>Filters{active > 0 ? ` (${active})` : ''}</summary>
      <div className="filter-grid">
        <Field label="From">
          {({ id }) => (
            <input
              id={id}
              type="date"
              value={filter.from ?? ''}
              onChange={(e) => set('from', e.target.value)}
            />
          )}
        </Field>
        <Field label="To">
          {({ id }) => (
            <input
              id={id}
              type="date"
              value={filter.to ?? ''}
              onChange={(e) => set('to', e.target.value)}
            />
          )}
        </Field>
        <Select
          label="Type"
          value={filter.type}
          options={SESSION_TYPES.map((t: SessionType) => [
            t,
            SESSION_TYPE_LABELS[t],
          ])}
          onChange={(v) => set('type', v)}
        />
        <Select
          label="Opponent"
          value={filter.opponent}
          options={opponents.map((o) => [o, o])}
          onChange={(v) => set('opponent', v)}
        />
        <Select
          label="Their rank"
          value={filter.opponentRank}
          options={RANKS.map((r: Rank) => [r, RANK_LABELS[r]])}
          onChange={(v) => set('opponentRank', v)}
        />
        <Select
          label="My form"
          value={filter.myForm}
          options={FORMS.map((f: Form) => [f, FORM_LABELS[f]])}
          onChange={(v) => set('myForm', v)}
        />
        <Select
          label="Their form"
          value={filter.opponentForm}
          options={FORMS.map((f: Form) => [f, FORM_LABELS[f]])}
          onChange={(v) => set('opponentForm', v)}
        />
        <Select
          label="Kind"
          value={filter.kind}
          options={MATCHUP_KINDS.map((k: MatchupKind) => [k, KIND_LABELS[k]])}
          onChange={(v) => set('kind', v)}
        />
      </div>
      {active > 0 && (
        <button type="button" onClick={() => onChange({})}>
          Clear filters
        </button>
      )}
    </details>
  )
}

function Select(props: {
  label: string
  value?: string
  options: [value: string, label: string][]
  onChange: (value: string) => void
}) {
  return (
    <Field label={props.label}>
      {({ id }) => (
        <select
          id={id}
          value={props.value ?? ''}
          onChange={(e) => props.onChange(e.target.value)}
        >
          <option value="">Any</option>
          {props.options.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      )}
    </Field>
  )
}
