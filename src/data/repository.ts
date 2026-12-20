import type { Backup } from '../logic/backup'
import type { TrackerDB } from './db'
import type {
  Matchup,
  MatchupInput,
  Opponent,
  Rank,
  Session,
  SessionInput,
  TallyField,
} from './types'
import {
  assertValid,
  isTally,
  validateMatchup,
  validateOpponent,
  validateSession,
  ValidationError,
} from './validate'

export class NotFoundError extends Error {
  constructor(what: string, id: string) {
    super(`${what} not found: ${id}`)
    this.name = 'NotFoundError'
  }
}

export interface RepositoryOptions {
  /** Current time; injectable so tests get predictable timestamps. */
  now?: () => Date
  /** New ids; injectable for tests. */
  newId?: () => string
}

const trimOrUndefined = (value: string | undefined) => {
  const t = value?.trim()
  return t ? t : undefined
}

/** Newest first: by date, then by creation time for sessions on the same day. */
const newestFirst = (a: Session, b: Session) =>
  b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)

/**
 * All reads and writes go through here. Components never touch IndexedDB
 * directly, which keeps them simple and lets this layer be unit tested.
 */
export function createRepository(
  db: TrackerDB,
  options: RepositoryOptions = {},
) {
  const now = () => (options.now ?? (() => new Date()))().toISOString()
  const newId = options.newId ?? (() => crypto.randomUUID())

  // ---- Sessions ----

  async function createSession(input: SessionInput): Promise<Session> {
    assertValid(validateSession(input))
    const ts = now()
    const session: Session = {
      id: newId(),
      date: input.date,
      type: input.type,
      name: input.name.trim(),
      notes: trimOrUndefined(input.notes),
      createdAt: ts,
      updatedAt: ts,
    }
    await db.add('sessions', session)
    return session
  }

  async function getSession(id: string): Promise<Session | undefined> {
    return db.get('sessions', id)
  }

  async function updateSession(
    id: string,
    patch: Partial<SessionInput>,
  ): Promise<Session> {
    const existing = await db.get('sessions', id)
    if (!existing) throw new NotFoundError('Session', id)
    const merged = { ...existing, ...patch }
    assertValid(validateSession(merged))
    const session: Session = {
      ...merged,
      name: merged.name.trim(),
      notes: trimOrUndefined(merged.notes),
      updatedAt: now(),
    }
    await db.put('sessions', session)
    return session
  }

  async function listSessions(): Promise<Session[]> {
    return (await db.getAll('sessions')).sort(newestFirst)
  }

  /** Sessions on a given day, newest first (used for "continue today's session"). */
  async function findSessionsByDate(date: string): Promise<Session[]> {
    return (await db.getAllFromIndex('sessions', 'by-date', date)).sort(
      newestFirst,
    )
  }

  /** Deletes the session and all its match-ups in one transaction (all or nothing). */
  async function deleteSession(id: string): Promise<void> {
    const tx = db.transaction(['sessions', 'matchups'], 'readwrite')
    const matchupIds = await tx
      .objectStore('matchups')
      .index('by-session')
      .getAllKeys(id)
    await Promise.all([
      ...matchupIds.map((mid) => tx.objectStore('matchups').delete(mid)),
      tx.objectStore('sessions').delete(id),
    ])
    await tx.done
  }

  // ---- Match-ups ----

  /**
   * Creates a match-up and records the opponent's current rank, so the next
   * match-up against them defaults to it (SPEC 4.2).
   */
  async function createMatchup(
    sessionId: string,
    input: MatchupInput,
  ): Promise<Matchup> {
    assertValid(validateMatchup(input))
    const tx = db.transaction(
      ['sessions', 'matchups', 'opponents'],
      'readwrite',
    )
    if (!(await tx.objectStore('sessions').get(sessionId))) {
      tx.abort()
      await tx.done.catch(() => {}) // the abort rejects tx.done; that's expected here
      throw new NotFoundError('Session', sessionId)
    }
    const ts = now()
    const opponent = input.opponent.trim()
    const matchup: Matchup = {
      id: newId(),
      sessionId,
      opponent,
      opponentRank: input.opponentRank,
      myForm: input.myForm,
      opponentForm: input.opponentForm,
      kind: input.kind,
      wins: input.wins ?? 0,
      losses: input.losses ?? 0,
      doubles: input.doubles ?? 0,
      worked: trimOrUndefined(input.worked),
      didnt: trimOrUndefined(input.didnt),
      notes: trimOrUndefined(input.notes),
      createdAt: ts,
      updatedAt: ts,
    }
    await tx.objectStore('matchups').add(matchup)
    await tx
      .objectStore('opponents')
      .put({ name: opponent, rank: input.opponentRank, updatedAt: ts })
    await tx.done
    return matchup
  }

  async function getMatchup(id: string): Promise<Matchup | undefined> {
    return db.get('matchups', id)
  }

  /**
   * Edits a match-up. Its rank snapshot can change here, but the opponent's
   * current rank only changes via setOpponentRank, so editing an old match-up
   * never rewrites who someone is today.
   */
  async function updateMatchup(
    id: string,
    patch: Partial<MatchupInput>,
  ): Promise<Matchup> {
    const existing = await db.get('matchups', id)
    if (!existing) throw new NotFoundError('Match-up', id)
    const merged = { ...existing, ...patch }
    assertValid(validateMatchup(merged))
    const matchup: Matchup = {
      ...merged,
      opponent: merged.opponent.trim(),
      worked: trimOrUndefined(merged.worked),
      didnt: trimOrUndefined(merged.didnt),
      notes: trimOrUndefined(merged.notes),
      updatedAt: now(),
    }
    await db.put('matchups', matchup)
    return matchup
  }

  /**
   * Adds `delta` (e.g. +1 for a tap, -1 for an undo) to one tally, never going
   * below 0. Read and write happen in one transaction, so quick repeated taps
   * can't overwrite each other.
   */
  async function adjustTally(
    id: string,
    field: TallyField,
    delta: number,
  ): Promise<Matchup> {
    if (!Number.isInteger(delta))
      throw new ValidationError({ [field]: 'Change must be a whole number.' })
    const tx = db.transaction('matchups', 'readwrite')
    const existing = await tx.store.get(id)
    if (!existing) {
      tx.abort()
      await tx.done.catch(() => {})
      throw new NotFoundError('Match-up', id)
    }
    const matchup: Matchup = {
      ...existing,
      [field]: Math.max(0, existing[field] + delta),
      updatedAt: now(),
    }
    await tx.store.put(matchup)
    await tx.done
    return matchup
  }

  /** Sets one tally to an exact value (for correcting a count). */
  async function setTally(
    id: string,
    field: TallyField,
    value: number,
  ): Promise<Matchup> {
    if (!isTally(value))
      throw new ValidationError({
        [field]: 'Must be a whole number, 0 or more.',
      })
    return updateMatchup(id, { [field]: value })
  }

  /** Match-ups in a session, in the order they were started. */
  async function listMatchups(sessionId: string): Promise<Matchup[]> {
    const list = await db.getAllFromIndex('matchups', 'by-session', sessionId)
    return list.sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  }

  async function listAllMatchups(): Promise<Matchup[]> {
    return db.getAll('matchups')
  }

  async function deleteMatchup(id: string): Promise<void> {
    await db.delete('matchups', id)
  }

  // ---- Opponents ----

  async function getOpponent(name: string): Promise<Opponent | undefined> {
    return db.get('opponents', name.trim())
  }

  /** All known opponents, alphabetical (for autocomplete). */
  async function listOpponents(): Promise<Opponent[]> {
    return (await db.getAll('opponents')).sort((a, b) =>
      a.name.localeCompare(b.name),
    )
  }

  /** Updates an opponent's current rank; existing match-ups keep their snapshot. */
  async function setOpponentRank(name: string, rank: Rank): Promise<Opponent> {
    assertValid(validateOpponent(name, rank))
    const opponent: Opponent = { name: name.trim(), rank, updatedAt: now() }
    await db.put('opponents', opponent)
    return opponent
  }

  // ---- Backup (SPEC 4.6) ----

  /** Everything, for export. */
  async function exportAll(): Promise<
    Pick<Backup, 'sessions' | 'matchups' | 'opponents'>
  > {
    return {
      sessions: await db.getAll('sessions'),
      matchups: await db.getAll('matchups'),
      opponents: await db.getAll('opponents'),
    }
  }

  /**
   * Loads a backup that parseBackup already checked, in one transaction, so a
   * failure leaves the data as it was.
   * - replace: wipe all three stores, then load the file.
   * - merge: match records by id (opponents by name); a record in the file
   *   wins only if its updatedAt is newer, so an old backup can't undo newer edits.
   */
  async function importBackup(
    backup: Pick<Backup, 'sessions' | 'matchups' | 'opponents'>,
    mode: 'replace' | 'merge',
  ): Promise<ImportSummary> {
    const tx = db.transaction(
      ['sessions', 'matchups', 'opponents'],
      'readwrite',
    )
    const summary: ImportSummary = { added: 0, updated: 0, unchanged: 0 }

    if (mode === 'replace') {
      await Promise.all([
        tx.objectStore('sessions').clear(),
        tx.objectStore('matchups').clear(),
        tx.objectStore('opponents').clear(),
      ])
    }

    async function load<S extends 'sessions' | 'matchups' | 'opponents'>(
      storeName: S,
      records: readonly TrackerValue<S>[],
      keyOf: (r: TrackerValue<S>) => string,
    ) {
      const store = tx.objectStore(storeName)
      for (const record of records) {
        const existing =
          mode === 'merge' ? await store.get(keyOf(record)) : undefined
        if (!existing) {
          summary.added++
        } else if (record.updatedAt > existing.updatedAt) {
          summary.updated++
        } else {
          summary.unchanged++
          continue
        }
        await store.put(record)
      }
    }

    await load('sessions', backup.sessions, (r) => r.id)
    await load('matchups', backup.matchups, (r) => r.id)
    await load('opponents', backup.opponents, (r) => r.name)
    await tx.done
    return summary
  }

  return {
    exportAll,
    importBackup,
    createSession,
    getSession,
    updateSession,
    listSessions,
    findSessionsByDate,
    deleteSession,
    createMatchup,
    getMatchup,
    updateMatchup,
    adjustTally,
    setTally,
    listMatchups,
    listAllMatchups,
    deleteMatchup,
    getOpponent,
    listOpponents,
    setOpponentRank,
  }
}

export interface ImportSummary {
  added: number
  updated: number
  unchanged: number
}

type TrackerValue<S extends 'sessions' | 'matchups' | 'opponents'> =
  S extends 'sessions' ? Session : S extends 'matchups' ? Matchup : Opponent

export type Repository = ReturnType<typeof createRepository>
