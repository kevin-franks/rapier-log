import type { Matchup, Opponent, Session } from '../data/types'
import {
  validateMatchup,
  validateOpponent,
  validateSession,
} from '../data/validate'

/** Backup file format (SPEC 4.6, section 6). Bump on breaking changes. */
export const SCHEMA_VERSION = 1

export interface Backup {
  schemaVersion: typeof SCHEMA_VERSION
  exportedAt: string // ISO timestamp
  sessions: Session[]
  matchups: Matchup[]
  opponents: Opponent[]
}

export function buildBackup(
  data: Pick<Backup, 'sessions' | 'matchups' | 'opponents'>,
  exportedAt: string,
): Backup {
  return { schemaVersion: SCHEMA_VERSION, exportedAt, ...data }
}

/** sca-tracker-YYYY-MM-DD.json */
export const backupFileName = (date: string) => `sca-tracker-${date}.json`

export type ParseResult =
  { ok: true; backup: Backup } | { ok: false; errors: string[] }

const MAX_ERRORS = 5
const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)
const isString = (v: unknown): v is string => typeof v === 'string' && v !== ''

/**
 * Checks a backup file before anything is written (SPEC 4.6). Returns the
 * first few problems in plain words, or the parsed backup.
 */
export function parseBackup(text: string): ParseResult {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return { ok: false, errors: ["This file isn't valid JSON."] }
  }
  if (!isObject(raw)) {
    return {
      ok: false,
      errors: ["This doesn't look like an SCA Tracker backup."],
    }
  }
  if (raw.schemaVersion !== SCHEMA_VERSION) {
    return {
      ok: false,
      errors: [
        raw.schemaVersion === undefined
          ? "This doesn't look like an SCA Tracker backup (no schema version)."
          : `Unsupported backup version ${String(raw.schemaVersion)}; this app reads version ${SCHEMA_VERSION}.`,
      ],
    }
  }

  const errors: string[] = []
  const fail = (msg: string) => {
    if (errors.length < MAX_ERRORS) errors.push(msg)
  }
  if (!isString(raw.exportedAt)) fail('Missing export date.')
  for (const key of ['sessions', 'matchups', 'opponents'] as const) {
    if (!Array.isArray(raw[key])) fail(`Missing list of ${key}.`)
  }
  if (errors.length > 0) return { ok: false, errors }

  const sessions = raw.sessions as unknown[]
  const matchups = raw.matchups as unknown[]
  const opponents = raw.opponents as unknown[]

  const hasRecordFields = (r: Record<string, unknown>) =>
    isString(r.id) && isString(r.createdAt) && isString(r.updatedAt)

  const sessionIds = new Set<string>()
  sessions.forEach((s, i) => {
    const where = `Session ${i + 1}`
    if (!isObject(s) || !hasRecordFields(s))
      return fail(`${where}: missing id or timestamps.`)
    const problems = Object.values(validateSession(s))
    if (problems.length) return fail(`${where}: ${problems.join(' ')}`)
    if (sessionIds.has(s.id as string)) return fail(`${where}: duplicate id.`)
    sessionIds.add(s.id as string)
  })

  const matchupIds = new Set<string>()
  matchups.forEach((m, i) => {
    const where = `Match-up ${i + 1}`
    if (!isObject(m) || !hasRecordFields(m))
      return fail(`${where}: missing id or timestamps.`)
    const problems = Object.values(validateMatchup(m))
    // validateMatchup checks tallies that are present; a backup must have all three.
    for (const f of ['wins', 'losses', 'doubles']) {
      if (m[f] === undefined) problems.push(`${f} is missing.`)
    }
    if (problems.length) return fail(`${where}: ${problems.join(' ')}`)
    if (!sessionIds.has(m.sessionId as string))
      return fail(`${where}: its session isn't in the file.`)
    if (matchupIds.has(m.id as string)) return fail(`${where}: duplicate id.`)
    matchupIds.add(m.id as string)
  })

  opponents.forEach((o, i) => {
    const where = `Opponent ${i + 1}`
    if (!isObject(o) || !isString(o.updatedAt))
      return fail(`${where}: missing timestamp.`)
    const problems = Object.values(validateOpponent(o.name, o.rank))
    if (problems.length) fail(`${where}: ${problems.join(' ')}`)
  })

  if (errors.length > 0) return { ok: false, errors }
  return { ok: true, backup: raw as unknown as Backup }
}

/** Whole days from one YYYY-MM-DD to another. */
export function daysBetween(from: string, to: string): number {
  const ms = (iso: string) => {
    const [y, m, d] = iso.split('-').map(Number)
    return Date.UTC(y, m - 1, d)
  }
  return Math.round((ms(to) - ms(from)) / 86_400_000)
}

/** After this many days without an export, Settings shows a reminder. */
export const REMIND_AFTER_DAYS = 30
