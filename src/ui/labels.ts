import type {
  Form,
  MatchupKind,
  Rank,
  SessionType,
  TallyField,
} from '../data/types'

export const FORM_LABELS: Record<Form, string> = {
  single: 'Single rapier',
  case: 'Case',
  dagger: 'Rapier & dagger',
  buckler: 'Rapier & buckler',
  cloak: 'Rapier & cloak',
  other: 'Other',
}

export const RANK_LABELS: Record<Rank, string> = {
  unknown: 'None known',
  'sea-dragon': 'Sea Dragon',
  'white-scarf': 'White Scarf',
  defense: 'Order of Defense',
}

export const SESSION_TYPE_LABELS: Record<SessionType, string> = {
  practice: 'Practice',
  event: 'Event',
}

export const KIND_LABELS: Record<MatchupKind, string> = {
  pickup: 'Pickup',
  tournament: 'Tournament',
}

/** Button text, singular noun for accessible names, and plural heading. */
export const TALLY_LABELS: Record<
  TallyField,
  { short: string; one: string; many: string }
> = {
  wins: { short: 'W', one: 'win', many: 'Wins' },
  losses: { short: 'L', one: 'loss', many: 'Losses' },
  doubles: { short: 'D', one: 'double', many: 'Doubles' },
}

export const ORDER_OF_PRECEDENCE_URL = 'https://op.atlantia.sca.org/'
