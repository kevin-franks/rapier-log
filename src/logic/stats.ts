import type { Form, Matchup, Rank, Session, SessionType } from '../data/types'
import { FORMS, SESSION_TYPES } from '../data/types'
import { totalFights } from './defaults'
import { EMPTY_TALLY, sumTallies, type Tally } from './history'

/** Stats filter (SPEC 4.4). Default: this year, all session types. */
export interface StatsFilter {
  from?: string // YYYY-MM-DD, inclusive
  to?: string // YYYY-MM-DD, inclusive
  type?: SessionType
}

/** Below this many fights a figure is marked "small sample". */
export const SMALL_SAMPLE = 5

export interface StatLine extends Tally {
  fights: number
  winPct: number // 0–100, whole number; doubles count as fights
  lossPct: number
  doublePct: number
  smallSample: boolean
}

export interface Row<K extends string = string> extends StatLine {
  key: K
}

export interface MonthRow {
  month: string // YYYY-MM
  fights: number
  vsWhiteScarf: number
}

export interface OpponentRow extends StatLine {
  name: string
}

export interface Stats {
  overall: StatLine
  byType: Row<SessionType>[]
  byMyForm: Row<Form>[]
  byOpponentForm: Row<Form>[]
  byRank: Row<Exclude<Rank, 'unknown'>>[]
  byMonth: MonthRow[]
  topOpponents: OpponentRow[]
}

/** Ranks shown in the "vs ranks" section, highest first. */
export const STAT_RANKS = ['defense', 'white-scarf', 'sea-dragon'] as const

const pct = (n: number, total: number) =>
  total === 0 ? 0 : Math.round((n / total) * 100)

export function statLine(t: Tally): StatLine {
  const fights = totalFights(t)
  return {
    ...t,
    fights,
    winPct: pct(t.wins, fights),
    lossPct: pct(t.losses, fights),
    doublePct: pct(t.doubles, fights),
    smallSample: fights < SMALL_SAMPLE,
  }
}

/** Default filter: from January 1 of the given date's year. */
export function thisYear(today: string): StatsFilter {
  return { from: `${today.slice(0, 4)}-01-01` }
}

function inFilter(s: Session, f: StatsFilter): boolean {
  if (f.from && s.date < f.from) return false
  if (f.to && s.date > f.to) return false
  if (f.type && s.type !== f.type) return false
  return true
}

/** Groups match-ups by a key and sums their tallies. */
function groupBy<K extends string>(
  list: readonly Matchup[],
  keyOf: (m: Matchup) => K,
): Map<K, Tally> {
  const map = new Map<K, Tally>()
  for (const m of list) {
    const k = keyOf(m)
    map.set(k, sumTallies([map.get(k) ?? EMPTY_TALLY, m]))
  }
  return map
}

/** Rows for every key in `keys` that has at least one fight, in `keys` order. */
function rows<K extends string>(
  keys: readonly K[],
  grouped: Map<K, Tally>,
): Row<K>[] {
  return keys
    .filter((k) => totalFights(grouped.get(k) ?? EMPTY_TALLY) > 0)
    .map((k) => ({ key: k, ...statLine(grouped.get(k)!) }))
}

/** Every month from first to last, inclusive, as YYYY-MM. */
function monthRange(first: string, last: string): string[] {
  const out: string[] = []
  let [y, m] = first.split('-').map(Number)
  const [ly, lm] = last.split('-').map(Number)
  while (y < ly || (y === ly && m <= lm)) {
    out.push(`${y}-${String(m).padStart(2, '0')}`)
    m++
    if (m > 12) {
      m = 1
      y++
    }
  }
  return out
}

/**
 * All stats for a filter, counted per fight from the tallies (SPEC 4.4).
 * Match-ups with 0 fights are left out entirely (SPEC 4.2). Rank stats use the
 * rank the opponent had at the time of the match-up.
 */
export function computeStats(
  sessions: readonly Session[],
  matchups: readonly Matchup[],
  filter: StatsFilter = {},
  topN = 10,
): Stats {
  const sessionById = new Map(
    sessions.filter((s) => inFilter(s, filter)).map((s) => [s.id, s]),
  )
  const list = matchups.filter(
    (m) => sessionById.has(m.sessionId) && totalFights(m) > 0,
  )

  const byType = groupBy(list, (m) => sessionById.get(m.sessionId)!.type)
  const byRank = groupBy(list, (m) => m.opponentRank)

  // Months: from the first to the last month with fights, gaps filled with 0.
  const monthOf = (m: Matchup) => sessionById.get(m.sessionId)!.date.slice(0, 7)
  const months = [...new Set(list.map(monthOf))].sort()
  const byMonth: MonthRow[] =
    months.length === 0
      ? []
      : monthRange(months[0], months[months.length - 1]).map((month) => {
          const inMonth = list.filter((m) => monthOf(m) === month)
          return {
            month,
            fights: inMonth.reduce((n, m) => n + totalFights(m), 0),
            vsWhiteScarf: inMonth
              .filter((m) => m.opponentRank === 'white-scarf')
              .reduce((n, m) => n + totalFights(m), 0),
          }
        })

  // Opponents: merged case-insensitively, shown with the first spelling seen.
  const names = new Map<string, string>()
  const byOpponent = groupBy(list, (m) => {
    const key = m.opponent.toLowerCase()
    if (!names.has(key)) names.set(key, m.opponent)
    return key
  })
  const topOpponents = [...byOpponent.entries()]
    .map(([key, t]) => ({ name: names.get(key)!, ...statLine(t) }))
    .sort((a, b) => b.fights - a.fights || a.name.localeCompare(b.name))
    .slice(0, topN)

  return {
    overall: statLine(sumTallies(list)),
    byType: rows(SESSION_TYPES, byType),
    byMyForm: rows(
      FORMS,
      groupBy(list, (m) => m.myForm),
    ),
    byOpponentForm: rows(
      FORMS,
      groupBy(list, (m) => m.opponentForm),
    ),
    byRank: STAT_RANKS.map((key) => ({
      key,
      ...statLine(byRank.get(key) ?? EMPTY_TALLY),
    })),
    byMonth,
    topOpponents,
  }
}
