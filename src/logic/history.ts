import type {
  Form,
  Matchup,
  MatchupKind,
  Rank,
  Session,
  SessionType,
} from '../data/types'

/** History filters (SPEC 4.3). Undefined = "any". */
export interface HistoryFilter {
  from?: string // YYYY-MM-DD, inclusive
  to?: string // YYYY-MM-DD, inclusive
  type?: SessionType
  opponent?: string
  opponentRank?: Rank // the rank at the time of the match-up
  myForm?: Form
  opponentForm?: Form
  kind?: MatchupKind
}

export interface Tally {
  wins: number
  losses: number
  doubles: number
}

export interface HistoryEntry {
  session: Session
  matchups: Matchup[] // the match-ups that pass the filter, in the order started
  totals: Tally // summed over those match-ups
}

export const EMPTY_TALLY: Tally = { wins: 0, losses: 0, doubles: 0 }

export function sumTallies(matchups: readonly Tally[]): Tally {
  return matchups.reduce(
    (t, m) => ({
      wins: t.wins + m.wins,
      losses: t.losses + m.losses,
      doubles: t.doubles + m.doubles,
    }),
    EMPTY_TALLY,
  )
}

/** True if any filter applies to match-ups (rather than whole sessions). */
export function hasMatchupFilter(f: HistoryFilter): boolean {
  return Boolean(
    f.opponent || f.opponentRank || f.myForm || f.opponentForm || f.kind,
  )
}

export function isFilterEmpty(f: HistoryFilter): boolean {
  return !f.from && !f.to && !f.type && !hasMatchupFilter(f)
}

function sessionMatches(s: Session, f: HistoryFilter): boolean {
  if (f.from && s.date < f.from) return false
  if (f.to && s.date > f.to) return false
  if (f.type && s.type !== f.type) return false
  return true
}

function matchupMatches(m: Matchup, f: HistoryFilter): boolean {
  if (f.opponent && m.opponent.toLowerCase() !== f.opponent.toLowerCase())
    return false
  if (f.opponentRank && m.opponentRank !== f.opponentRank) return false
  if (f.myForm && m.myForm !== f.myForm) return false
  if (f.opponentForm && m.opponentForm !== f.opponentForm) return false
  if (f.kind && m.kind !== f.kind) return false
  return true
}

/**
 * Sessions newest first, each with its match-ups that pass the filter.
 * Session filters (dates, type) pick sessions; match-up filters pick
 * match-ups, and then sessions with no matching match-ups are left out.
 */
export function buildHistory(
  sessions: readonly Session[],
  matchups: readonly Matchup[],
  filter: HistoryFilter = {},
): HistoryEntry[] {
  const bySession = new Map<string, Matchup[]>()
  for (const m of matchups) {
    if (!matchupMatches(m, filter)) continue
    const list = bySession.get(m.sessionId) ?? []
    list.push(m)
    bySession.set(m.sessionId, list)
  }
  const matchupFilterOn = hasMatchupFilter(filter)

  return [...sessions]
    .filter((s) => sessionMatches(s, filter))
    .sort(
      (a, b) =>
        b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt),
    )
    .map((session) => {
      const list = (bySession.get(session.id) ?? []).sort((a, b) =>
        a.createdAt.localeCompare(b.createdAt),
      )
      return { session, matchups: list, totals: sumTallies(list) }
    })
    .filter((entry) => !matchupFilterOn || entry.matchups.length > 0)
}

/** Distinct opponent names seen in match-ups, alphabetical (for the filter list). */
export function opponentNames(matchups: readonly Matchup[]): string[] {
  const byKey = new Map<string, string>()
  for (const m of matchups) {
    const key = m.opponent.toLowerCase()
    if (!byKey.has(key)) byKey.set(key, m.opponent)
  }
  return [...byKey.values()].sort((a, b) => a.localeCompare(b))
}
