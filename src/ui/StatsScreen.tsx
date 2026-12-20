import { useCallback, useState } from 'react'
import type { View } from '../App'
import { SESSION_TYPES, type SessionType } from '../data/types'
import {
  computeStats,
  thisYear,
  type MonthRow,
  type Row,
  type StatLine,
  type StatsFilter,
} from '../logic/stats'
import { Field } from './Field'
import { FORM_LABELS, RANK_LABELS, SESSION_TYPE_LABELS } from './labels'
import { useRepo } from './RepoContext'
import { useLoad } from './useLoad'

interface Props {
  today: string
  filter: StatsFilter
  onFilterChange: (filter: StatsFilter) => void
  navigate: (view: View) => void
}

/** Win rates and counts that answer training questions (SPEC 4.4). */
export function StatsScreen({
  today,
  filter,
  onFilterChange,
  navigate,
}: Props) {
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

  const stats = computeStats(data.sessions, data.matchups, filter)
  const { overall } = stats

  return (
    <>
      <button
        type="button"
        className="link"
        onClick={() => navigate({ name: 'home' })}
      >
        ← Home
      </button>
      <h1>Stats</h1>

      <StatsFilters today={today} filter={filter} onChange={onFilterChange} />

      {overall.fights === 0 ? (
        <p>No fights in this period yet.</p>
      ) : (
        <>
          <section aria-labelledby="overall-heading">
            <h2 id="overall-heading">
              Overall
              <SmallSample line={overall} />
            </h2>
            <div className="tiles">
              <Tile label="Fights" value={String(overall.fights)} />
              <Tile label="Win" value={`${overall.winPct}%`} />
              <Tile label="Loss" value={`${overall.lossPct}%`} />
              <Tile label="Double" value={`${overall.doublePct}%`} />
            </div>
            <p className="meta">
              {overall.wins}-{overall.losses}-{overall.doubles} (W-L-D).
              Percentages count doubles as fights.
            </p>
          </section>

          <StatTable
            title="Practice vs event"
            rows={stats.byType}
            label={(k: SessionType) => SESSION_TYPE_LABELS[k]}
          />
          <StatTable
            title="By my form"
            rows={stats.byMyForm}
            label={(k) => FORM_LABELS[k]}
          />
          <StatTable
            title="By their form"
            rows={stats.byOpponentForm}
            label={(k) => FORM_LABELS[k]}
          />
          <StatTable
            title="Against ranks"
            note="Rank at the time of the match-up."
            rows={stats.byRank}
            label={(k) => RANK_LABELS[k]}
            showEmpty
          />

          <MonthChart months={stats.byMonth} />

          <StatTable
            title="Most-fought opponents"
            rows={stats.topOpponents.map((o) => ({ ...o, key: o.name }))}
            label={(k) => k}
          />
        </>
      )}
    </>
  )
}

function StatsFilters({
  today,
  filter,
  onChange,
}: {
  today: string
  filter: StatsFilter
  onChange: (f: StatsFilter) => void
}) {
  const set = (key: keyof StatsFilter, value: string) => {
    const next = { ...filter }
    if (value) (next as Record<string, string>)[key] = value
    else delete next[key]
    onChange(next)
  }
  const year = thisYear(today)
  const isThisYear = filter.from === year.from && !filter.to
  const isAllTime = !filter.from && !filter.to

  return (
    <div className="stats-filters">
      <div className="button-row" role="group" aria-label="Period">
        <button
          type="button"
          aria-pressed={isThisYear}
          onClick={() => onChange({ ...year, type: filter.type })}
        >
          This year
        </button>
        <button
          type="button"
          aria-pressed={isAllTime}
          onClick={() => onChange({ type: filter.type })}
        >
          All time
        </button>
      </div>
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
        <Field label="Type">
          {({ id }) => (
            <select
              id={id}
              value={filter.type ?? ''}
              onChange={(e) => set('type', e.target.value)}
            >
              <option value="">All</option>
              {SESSION_TYPES.map((t) => (
                <option key={t} value={t}>
                  {SESSION_TYPE_LABELS[t]}
                </option>
              ))}
            </select>
          )}
        </Field>
      </div>
    </div>
  )
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="tile">
      <div className="tile-value">{value}</div>
      <div className="tile-label">{label}</div>
    </div>
  )
}

function SmallSample({ line }: { line: StatLine }) {
  // The leading space keeps "Event small sample" two words for screen readers.
  return line.smallSample ? (
    <>
      {' '}
      <span className="badge" title="Fewer than 5 fights">
        small sample
      </span>
    </>
  ) : null
}

function StatTable<K extends string>({
  title,
  note,
  rows,
  label,
  showEmpty = false,
}: {
  title: string
  note?: string
  rows: Row<K>[]
  label: (key: K) => string
  showEmpty?: boolean
}) {
  const shown = showEmpty ? rows : rows.filter((r) => r.fights > 0)
  if (shown.length === 0) return null
  const headingId = `h-${title.replace(/\W+/g, '-').toLowerCase()}`
  return (
    <section aria-labelledby={headingId}>
      <h2 id={headingId}>{title}</h2>
      {note && <p className="meta">{note}</p>}
      <table className="stat-table" aria-labelledby={headingId}>
        <thead>
          <tr>
            <th scope="col"></th>
            <th scope="col">Fights</th>
            <th scope="col">W-L-D</th>
            <th scope="col">Win</th>
          </tr>
        </thead>
        <tbody>
          {shown.map((r) => (
            <tr key={r.key}>
              <th scope="row">
                {label(r.key)}
                {r.fights > 0 && <SmallSample line={r} />}
              </th>
              <td>{r.fights}</td>
              <td>
                {r.wins}-{r.losses}-{r.doubles}
              </td>
              <td>{r.fights > 0 ? `${r.winPct}%` : '–'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}

const monthLabel = (month: string) => {
  const [y, m] = month.split('-').map(Number)
  return new Date(y, m - 1, 1).toLocaleDateString('en-US', {
    month: 'short',
    year: 'numeric',
  })
}

/**
 * Fights per month as horizontal stacked bars: fights vs White Scarves
 * (series 2) then other fights (series 1), total at the bar's tip.
 * A table view carries the same numbers.
 */
function MonthChart({ months }: { months: MonthRow[] }) {
  const [asTable, setAsTable] = useState(false)
  const max = Math.max(1, ...months.map((m) => m.fights))

  return (
    <section aria-labelledby="months-heading" className="viz-root">
      <div className="section-head">
        <h2 id="months-heading">Fights per month</h2>
        <button
          type="button"
          className="link"
          aria-pressed={asTable}
          onClick={() => setAsTable(!asTable)}
        >
          {asTable ? 'Show chart' : 'Show table'}
        </button>
      </div>
      <ul className="legend" aria-label="Legend">
        <li>
          <span className="swatch swatch-ws" aria-hidden="true" /> vs White
          Scarves
        </li>
        <li>
          <span className="swatch swatch-other" aria-hidden="true" /> Other
          fights
        </li>
      </ul>
      {asTable ? (
        <table className="stat-table" aria-labelledby="months-heading">
          <thead>
            <tr>
              <th scope="col">Month</th>
              <th scope="col">Fights</th>
              <th scope="col">vs White Scarves</th>
            </tr>
          </thead>
          <tbody>
            {months.map((m) => (
              <tr key={m.month}>
                <th scope="row">{monthLabel(m.month)}</th>
                <td>{m.fights}</td>
                <td>{m.vsWhiteScarf}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <ol className="month-chart" aria-labelledby="months-heading">
          {months.map((m) => {
            const other = m.fights - m.vsWhiteScarf
            const summary = `${monthLabel(m.month)}: ${m.fights} fights, ${m.vsWhiteScarf} vs White Scarves`
            return (
              // title gives the hover tooltip; tabIndex lets keyboard and
              // touch users reach the same text via aria-label.
              <li
                key={m.month}
                className="month-row"
                title={summary}
                aria-label={summary}
                tabIndex={0}
              >
                <span className="month-label" aria-hidden="true">
                  {monthLabel(m.month)}
                </span>
                <span className="month-track" aria-hidden="true">
                  <span
                    className="month-bar"
                    style={{ width: `${(m.fights / max) * 100}%` }}
                  >
                    {m.vsWhiteScarf > 0 && (
                      <span
                        className="seg seg-ws"
                        style={{ flexGrow: m.vsWhiteScarf }}
                      />
                    )}
                    {other > 0 && (
                      <span
                        className="seg seg-other"
                        style={{ flexGrow: other }}
                      />
                    )}
                  </span>
                  <span className="month-total">{m.fights}</span>
                </span>
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}
