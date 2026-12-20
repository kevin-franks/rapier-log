// Domain types from SPEC.md section 6.
// The `as const` arrays are the single source of truth: the union types are
// derived from them, and validation/UI pick-lists reuse the same arrays.

export const FORMS = [
  'single',
  'case',
  'dagger',
  'buckler',
  'cloak',
  'other',
] as const
export type Form = (typeof FORMS)[number]

/** 'unknown' = no known award (SPEC D5). */
export const RANKS = [
  'unknown',
  'sea-dragon',
  'white-scarf',
  'defense',
] as const
export type Rank = (typeof RANKS)[number]

export const SESSION_TYPES = ['practice', 'event'] as const
export type SessionType = (typeof SESSION_TYPES)[number]

export const MATCHUP_KINDS = ['pickup', 'tournament'] as const
export type MatchupKind = (typeof MATCHUP_KINDS)[number]

export const TALLY_FIELDS = ['wins', 'losses', 'doubles'] as const
export type TallyField = (typeof TALLY_FIELDS)[number]

export interface Session {
  id: string
  date: string // YYYY-MM-DD
  type: SessionType
  name: string // event name or practice location
  notes?: string
  createdAt: string // ISO timestamp
  updatedAt: string
}

export interface Matchup {
  id: string
  sessionId: string
  opponent: string // matches Opponent.name
  opponentRank: Rank // snapshot at the time of the match-up
  myForm: Form
  opponentForm: Form
  kind: MatchupKind
  wins: number // integers >= 0
  losses: number
  doubles: number
  worked?: string
  didnt?: string
  notes?: string
  createdAt: string
  updatedAt: string
}

export interface Opponent {
  name: string // key: SCA name as entered
  rank: Rank // current rank
  updatedAt: string
}

/** Fields the user supplies; ids and timestamps are added by the repository. */
export type SessionInput = Pick<Session, 'date' | 'type' | 'name' | 'notes'>

export type MatchupInput = Pick<
  Matchup,
  | 'opponent'
  | 'opponentRank'
  | 'myForm'
  | 'opponentForm'
  | 'kind'
  | 'worked'
  | 'didnt'
  | 'notes'
> &
  Partial<Pick<Matchup, TallyField>>
