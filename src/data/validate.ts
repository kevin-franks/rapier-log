import {
  FORMS,
  MATCHUP_KINDS,
  RANKS,
  SESSION_TYPES,
  TALLY_FIELDS,
  type MatchupInput,
  type SessionInput,
} from './types'

/** Field name -> human-readable message. Empty object = valid. */
export type FieldErrors = Record<string, string>

export class ValidationError extends Error {
  readonly fields: FieldErrors

  constructor(fields: FieldErrors) {
    super(`Invalid input: ${Object.keys(fields).join(', ')}`)
    this.name = 'ValidationError'
    this.fields = fields
  }
}

const isOneOf = <T extends string>(
  list: readonly T[],
  value: unknown,
): value is T =>
  typeof value === 'string' && (list as readonly string[]).includes(value)

/** True for a real calendar date in YYYY-MM-DD form (rejects 2027-02-30). */
export function isIsoDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    return false
  const d = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value
}

export const isTally = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0

const blank = (value: unknown) =>
  typeof value !== 'string' || value.trim() === ''

export function validateSession(input: Partial<SessionInput>): FieldErrors {
  const errors: FieldErrors = {}
  if (!isIsoDate(input.date)) errors.date = 'Enter a valid date.'
  if (!isOneOf(SESSION_TYPES, input.type))
    errors.type = 'Choose practice or event.'
  if (blank(input.name)) {
    errors.name =
      input.type === 'event'
        ? 'Enter the event name.'
        : 'Enter the practice location.'
  }
  return errors
}

export function validateMatchup(input: Partial<MatchupInput>): FieldErrors {
  const errors: FieldErrors = {}
  if (blank(input.opponent)) errors.opponent = "Enter your opponent's name."
  if (!isOneOf(RANKS, input.opponentRank))
    errors.opponentRank = 'Choose a rank.'
  if (!isOneOf(FORMS, input.myForm)) errors.myForm = 'Choose your form.'
  if (!isOneOf(FORMS, input.opponentForm))
    errors.opponentForm = "Choose your opponent's form."
  if (!isOneOf(MATCHUP_KINDS, input.kind))
    errors.kind = 'Choose pickup or tournament.'
  for (const field of TALLY_FIELDS) {
    const value = input[field]
    if (value !== undefined && !isTally(value))
      errors[field] = 'Must be a whole number, 0 or more.'
  }
  return errors
}

export function validateOpponent(name: unknown, rank: unknown): FieldErrors {
  const errors: FieldErrors = {}
  if (blank(name)) errors.opponent = "Enter your opponent's name."
  if (!isOneOf(RANKS, rank)) errors.opponentRank = 'Choose a rank.'
  return errors
}

/** Throws ValidationError if there are any errors. */
export function assertValid(errors: FieldErrors): void {
  if (Object.keys(errors).length > 0) throw new ValidationError(errors)
}
