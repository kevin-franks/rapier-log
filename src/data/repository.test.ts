import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { openTrackerDB, type TrackerDB } from './db'
import { createRepository, NotFoundError, type Repository } from './repository'
import type { MatchupInput, SessionInput } from './types'
import { ValidationError } from './validate'

const practice: SessionInput = {
  date: '2027-01-12',
  type: 'practice',
  name: 'Hidden Mountain park',
}
const event: SessionInput = {
  date: '2027-01-15',
  type: 'event',
  name: 'Nottinghill Coill Baronial Birthday',
}

const aldric: MatchupInput = {
  opponent: 'Lord Aldric',
  opponentRank: 'unknown',
  myForm: 'single',
  opponentForm: 'dagger',
  kind: 'pickup',
}

let db: TrackerDB
let repo: Repository
let dbCount = 0

beforeEach(async () => {
  // A fresh database per test, plus a fake clock that ticks 1 minute per call
  // and sequential ids, so results are predictable.
  db = await openTrackerDB(`test-${++dbCount}`)
  let minutes = 0
  let ids = 0
  repo = createRepository(db, {
    now: () => new Date(Date.UTC(2027, 0, 1, 12, minutes++)),
    newId: () => `id-${++ids}`,
  })
})

afterEach(() => db.close())

describe('sessions', () => {
  it('creates a session with id, trimmed text and timestamps', async () => {
    const s = await repo.createSession({
      ...practice,
      name: '  Park  ',
      notes: '  tired  ',
    })
    expect(s).toMatchObject({
      id: 'id-1',
      name: 'Park',
      notes: 'tired',
      type: 'practice',
    })
    expect(s.createdAt).toBe(s.updatedAt)
    expect(await repo.getSession(s.id)).toEqual(s)
  })

  it('drops blank notes', async () => {
    const s = await repo.createSession({ ...practice, notes: '   ' })
    expect(s.notes).toBeUndefined()
  })

  it('rejects invalid sessions and saves nothing', async () => {
    await expect(
      repo.createSession({ ...practice, name: '' }),
    ).rejects.toBeInstanceOf(ValidationError)
    expect(await repo.listSessions()).toEqual([])
  })

  it('updates notes later and bumps updatedAt (SPEC 4.1)', async () => {
    const s = await repo.createSession(practice)
    const updated = await repo.updateSession(s.id, {
      notes: 'Worked parry-riposte all night',
    })
    expect(updated.notes).toBe('Worked parry-riposte all night')
    expect(updated.updatedAt > s.updatedAt).toBe(true)
    expect(updated.createdAt).toBe(s.createdAt)
  })

  it('validates updates and reports missing sessions', async () => {
    const s = await repo.createSession(practice)
    await expect(
      repo.updateSession(s.id, { name: ' ' }),
    ).rejects.toBeInstanceOf(ValidationError)
    await expect(
      repo.updateSession('nope', { notes: 'x' }),
    ).rejects.toBeInstanceOf(NotFoundError)
  })

  it('lists newest first, by date then creation time', async () => {
    const a = await repo.createSession(practice) // Jan 12
    const b = await repo.createSession(event) // Jan 15
    const c = await repo.createSession({ ...practice, name: 'Second practice' }) // Jan 12, later
    expect((await repo.listSessions()).map((s) => s.id)).toEqual([
      b.id,
      c.id,
      a.id,
    ])
  })

  it("finds today's sessions for 'continue today's session' (SPEC 4.1)", async () => {
    await repo.createSession(practice)
    const e = await repo.createSession(event)
    expect(await repo.findSessionsByDate('2027-01-15')).toEqual([e])
    expect(await repo.findSessionsByDate('2027-02-01')).toEqual([])
  })

  it('deleting a session also deletes its match-ups (SPEC 4.1)', async () => {
    const s = await repo.createSession(practice)
    const other = await repo.createSession(event)
    await repo.createMatchup(s.id, aldric)
    await repo.createMatchup(s.id, { ...aldric, opponent: 'Lady Mira' })
    const kept = await repo.createMatchup(other.id, aldric)

    await repo.deleteSession(s.id)

    expect(await repo.getSession(s.id)).toBeUndefined()
    expect(await repo.listAllMatchups()).toEqual([kept])
  })
})

describe('match-ups', () => {
  it('creates a match-up with tallies starting at 0', async () => {
    const s = await repo.createSession(practice)
    const m = await repo.createMatchup(s.id, aldric)
    expect(m).toMatchObject({
      sessionId: s.id,
      wins: 0,
      losses: 0,
      doubles: 0,
      opponent: 'Lord Aldric',
    })
    expect(await repo.listMatchups(s.id)).toEqual([m])
  })

  it("records the opponent's current rank for future defaults (SPEC 4.2)", async () => {
    const s = await repo.createSession(event)
    await repo.createMatchup(s.id, {
      ...aldric,
      opponent: ' Lord Aldric ',
      opponentRank: 'white-scarf',
    })
    expect(await repo.getOpponent('Lord Aldric')).toMatchObject({
      rank: 'white-scarf',
    })
  })

  it('rejects a match-up for a missing session and saves nothing', async () => {
    await expect(repo.createMatchup('nope', aldric)).rejects.toBeInstanceOf(
      NotFoundError,
    )
    expect(await repo.listAllMatchups()).toEqual([])
    expect(await repo.listOpponents()).toEqual([])
  })

  it('rejects invalid match-ups (SPEC 4.2)', async () => {
    const s = await repo.createSession(practice)
    await expect(
      repo.createMatchup(s.id, { ...aldric, opponent: '' }),
    ).rejects.toBeInstanceOf(ValidationError)
  })

  it('lists a session’s match-ups in the order they were started', async () => {
    const s = await repo.createSession(practice)
    const first = await repo.createMatchup(s.id, aldric)
    const second = await repo.createMatchup(s.id, { ...aldric, myForm: 'case' })
    expect((await repo.listMatchups(s.id)).map((m) => m.id)).toEqual([
      first.id,
      second.id,
    ])
  })

  it('edits notes and forms, and deletes', async () => {
    const s = await repo.createSession(practice)
    const m = await repo.createMatchup(s.id, aldric)
    const edited = await repo.updateMatchup(m.id, {
      notes: ' Kept dropping my guard ',
      opponentForm: 'buckler',
    })
    expect(edited).toMatchObject({
      notes: 'Kept dropping my guard',
      opponentForm: 'buckler',
    })
    await repo.deleteMatchup(m.id)
    expect(await repo.getMatchup(m.id)).toBeUndefined()
  })

  it('reports missing match-ups', async () => {
    await expect(
      repo.updateMatchup('nope', { notes: 'x' }),
    ).rejects.toBeInstanceOf(NotFoundError)
    await expect(repo.adjustTally('nope', 'wins', 1)).rejects.toBeInstanceOf(
      NotFoundError,
    )
  })
})

describe('tallies (SPEC 4.2)', () => {
  it('adds one fight per tap', async () => {
    const s = await repo.createSession(practice)
    const m = await repo.createMatchup(s.id, aldric)
    await repo.adjustTally(m.id, 'wins', 1)
    await repo.adjustTally(m.id, 'wins', 1)
    await repo.adjustTally(m.id, 'losses', 1)
    const after = await repo.adjustTally(m.id, 'doubles', 1)
    expect(after).toMatchObject({ wins: 2, losses: 1, doubles: 1 })
  })

  it("doesn't lose taps that happen at the same time", async () => {
    const s = await repo.createSession(practice)
    const m = await repo.createMatchup(s.id, aldric)
    await Promise.all(
      Array.from({ length: 5 }, () => repo.adjustTally(m.id, 'wins', 1)),
    )
    expect((await repo.getMatchup(m.id))?.wins).toBe(5)
  })

  it('corrects by decreasing, never below 0', async () => {
    const s = await repo.createSession(practice)
    const m = await repo.createMatchup(s.id, { ...aldric, losses: 1 })
    expect((await repo.adjustTally(m.id, 'losses', -1)).losses).toBe(0)
    expect((await repo.adjustTally(m.id, 'losses', -1)).losses).toBe(0)
  })

  it('sets an exact count, rejecting invalid values', async () => {
    const s = await repo.createSession(practice)
    const m = await repo.createMatchup(s.id, aldric)
    expect((await repo.setTally(m.id, 'wins', 7)).wins).toBe(7)
    await expect(repo.setTally(m.id, 'wins', -2)).rejects.toBeInstanceOf(
      ValidationError,
    )
    await expect(repo.setTally(m.id, 'wins', 1.5)).rejects.toBeInstanceOf(
      ValidationError,
    )
    await expect(repo.adjustTally(m.id, 'wins', 0.5)).rejects.toBeInstanceOf(
      ValidationError,
    )
    expect((await repo.getMatchup(m.id))?.wins).toBe(7)
  })
})

describe('opponents (SPEC 4.2, D5)', () => {
  it('changing current rank keeps the rank snapshot on existing match-ups', async () => {
    const s = await repo.createSession(event)
    const m = await repo.createMatchup(s.id, aldric) // unknown at the time
    await repo.setOpponentRank('Lord Aldric', 'sea-dragon')

    expect(await repo.getOpponent('Lord Aldric')).toMatchObject({
      rank: 'sea-dragon',
    })
    expect((await repo.getMatchup(m.id))?.opponentRank).toBe('unknown')
  })

  it('editing an old match-up’s rank does not change the current rank', async () => {
    const s = await repo.createSession(event)
    const m = await repo.createMatchup(s.id, aldric)
    await repo.setOpponentRank('Lord Aldric', 'white-scarf')
    await repo.updateMatchup(m.id, { opponentRank: 'sea-dragon' })
    expect(await repo.getOpponent('Lord Aldric')).toMatchObject({
      rank: 'white-scarf',
    })
  })

  it('lists opponents alphabetically and validates rank changes', async () => {
    const s = await repo.createSession(event)
    await repo.createMatchup(s.id, { ...aldric, opponent: 'Mira' })
    await repo.createMatchup(s.id, { ...aldric, opponent: 'Aldric' })
    expect((await repo.listOpponents()).map((o) => o.name)).toEqual([
      'Aldric',
      'Mira',
    ])
    await expect(
      repo.setOpponentRank('Mira', 'baron' as never),
    ).rejects.toBeInstanceOf(ValidationError)
  })
})

describe('persistence (SPEC 4.2)', () => {
  it('data survives closing and reopening the database', async () => {
    const name = `test-persist-${dbCount}`
    const first = await openTrackerDB(name)
    const s = await createRepository(first).createSession(practice)
    first.close()

    const second = await openTrackerDB(name)
    expect(await createRepository(second).getSession(s.id)).toEqual(s)
    second.close()
  })
})

describe('backup export and import (4.6)', () => {
  async function seedOne() {
    const s = await repo.createSession(practice)
    const m = await repo.createMatchup(s.id, { ...aldric, wins: 2 })
    return { s, m }
  }

  it('exports everything and replaces the data with an export', async () => {
    const { s, m } = await seedOne()
    const exported = await repo.exportAll()
    expect(exported.sessions).toEqual([s])
    expect(exported.matchups).toEqual([m])
    expect(exported.opponents.map((o) => o.name)).toEqual(['Lord Aldric'])

    await repo.createSession(event) // made after the export
    const summary = await repo.importBackup(exported, 'replace')
    expect(summary).toEqual({ added: 3, updated: 0, unchanged: 0 })
    expect(await repo.exportAll()).toEqual(exported)
  })

  it('merges by id: adds new records, newer edits win, older ones are skipped', async () => {
    const { s, m } = await seedOne()
    const backup = await repo.exportAll() // m has 2 wins here

    await repo.adjustTally(m.id, 'wins', 1) // now 3 wins, newer than the backup
    const other = {
      ...s,
      id: 'from-phone',
      name: 'Phone session',
      createdAt: '2027-02-01T00:00:00.000Z',
      updatedAt: '2027-02-01T00:00:00.000Z',
    }
    const renamed = {
      ...s,
      name: 'Renamed later',
      updatedAt: '2030-01-01T00:00:00.000Z',
    }

    const summary = await repo.importBackup(
      { ...backup, sessions: [renamed, other] },
      'merge',
    )
    expect(summary).toEqual({ added: 1, updated: 1, unchanged: 2 })
    expect((await repo.getSession(s.id))?.name).toBe('Renamed later')
    expect(await repo.getSession('from-phone')).toBeDefined()
    expect((await repo.getMatchup(m.id))?.wins).toBe(3) // newer local edit kept
  })
})
