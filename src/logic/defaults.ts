import type { SCAEvent } from './calendar'
import type {
  Form,
  Matchup,
  Opponent,
  Rank,
  Session,
  SessionType,
} from '../data/types'

// Pure functions that pick form defaults from past data (SPEC 4.1, 4.2).
// Kept out of components so they're easy to test and reuse.

const byNewest = <T extends { createdAt: string }>(list: readonly T[]) =>
  [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt))

/** Session type defaults to the last one used, else practice. */
export function defaultSessionType(sessions: readonly Session[]): SessionType {
  return byNewest(sessions)[0]?.type ?? 'practice'
}

/** Distinct past session names of a type, most recent first (for autocomplete). */
export function pastSessionNames(
  sessions: readonly Session[],
  type: SessionType,
): string[] {
  const names = byNewest(sessions)
    .filter((s) => s.type === type)
    .map((s) => s.name)
  return [...new Set(names)]
}

/** My form defaults to the last one I used, else single rapier. */
export function defaultMyForm(matchups: readonly Matchup[]): Form {
  return byNewest(matchups)[0]?.myForm ?? 'single'
}

/** Opponent's form defaults to the last form they used against me, if any. */
export function lastOpponentForm(
  matchups: readonly Matchup[],
  opponent: string,
): Form | undefined {
  const name = opponent.trim().toLowerCase()
  return byNewest(matchups).find((m) => m.opponent.toLowerCase() === name)
    ?.opponentForm
}

/** Known opponent by name, ignoring case and surrounding spaces. */
export function findOpponent(
  opponents: readonly Opponent[],
  name: string,
): Opponent | undefined {
  const key = name.trim().toLowerCase()
  if (!key) return undefined
  return opponents.find((o) => o.name.toLowerCase() === key)
}

/** Opponent's current rank, else unknown. */
export function defaultRank(
  opponents: readonly Opponent[],
  name: string,
): Rank {
  return findOpponent(opponents, name)?.rank ?? 'unknown'
}

export const totalFights = (m: Pick<Matchup, 'wins' | 'losses' | 'doubles'>) =>
  m.wins + m.losses + m.doubles

/**
 * Event-name suggestions (SPEC 4.5): events happening today first, then names
 * I've used before, then calendar events from the last 2 weeks onward
 * (so a session can be logged a few days late). No duplicates.
 */
export function eventNameSuggestions(
  sessions: readonly Session[],
  events: readonly SCAEvent[],
  today: string,
): string[] {
  const twoWeeksAgo = shiftDays(today, -14)
  const happening = events.filter((e) => e.start <= today && today <= e.end)
  const recentAndUpcoming = events
    .filter((e) => e.end >= twoWeeksAgo)
    .sort((a, b) => a.start.localeCompare(b.start))
  return [
    ...new Set([
      ...happening.map((e) => e.name),
      ...pastSessionNames(sessions, 'event'),
      ...recentAndUpcoming.map((e) => e.name),
    ]),
  ]
}

/** YYYY-MM-DD plus `days` (negative for earlier). */
function shiftDays(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1, d + days))
  return date.toISOString().slice(0, 10)
}
