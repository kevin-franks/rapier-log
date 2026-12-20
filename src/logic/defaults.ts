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
