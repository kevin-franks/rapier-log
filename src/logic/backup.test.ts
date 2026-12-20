import { describe, expect, it } from 'vitest'
import type { Matchup, Opponent, Session } from '../data/types'
import { backupFileName, buildBackup, daysBetween, parseBackup } from './backup'

const session: Session = {
  id: 's1',
  date: '2027-01-12',
  type: 'practice',
  name: 'Park',
  createdAt: '2027-01-12T18:00:00.000Z',
  updatedAt: '2027-01-12T18:00:00.000Z',
}
const matchup: Matchup = {
  id: 'm1',
  sessionId: 's1',
  opponent: 'Lord Aldric',
  opponentRank: 'white-scarf',
  myForm: 'single',
  opponentForm: 'dagger',
  kind: 'pickup',
  wins: 3,
  losses: 2,
  doubles: 0,
  createdAt: '2027-01-12T18:05:00.000Z',
  updatedAt: '2027-01-12T18:30:00.000Z',
}
const opponent: Opponent = {
  name: 'Lord Aldric',
  rank: 'white-scarf',
  updatedAt: '2027-01-12T18:05:00.000Z',
}
const good = buildBackup(
  { sessions: [session], matchups: [matchup], opponents: [opponent] },
  '2027-01-13T09:00:00.000Z',
)
const text = (b: unknown) => JSON.stringify(b)

describe('buildBackup', () => {
  it('wraps all data with a schema version and export time', () => {
    expect(good).toMatchObject({
      schemaVersion: 1,
      exportedAt: '2027-01-13T09:00:00.000Z',
    })
    expect(backupFileName('2027-01-13')).toBe('sca-tracker-2027-01-13.json')
  })
})

describe('parseBackup', () => {
  it('accepts a backup it made (round trip)', () => {
    expect(parseBackup(text(good))).toEqual({ ok: true, backup: good })
  })

  it('rejects files that are not backups', () => {
    expect(parseBackup('not json')).toEqual({
      ok: false,
      errors: ["This file isn't valid JSON."],
    })
    expect(parseBackup('[1,2]')).toMatchObject({ ok: false })
    expect(parseBackup(text({ hello: 'world' }))).toMatchObject({
      ok: false,
      errors: [expect.stringContaining('no schema version')],
    })
    expect(parseBackup(text({ ...good, schemaVersion: 2 }))).toMatchObject({
      ok: false,
      errors: [expect.stringContaining('Unsupported backup version 2')],
    })
    expect(parseBackup(text({ ...good, matchups: undefined }))).toMatchObject({
      ok: false,
      errors: ['Missing list of matchups.'],
    })
  })

  it('reports invalid records with their position', () => {
    const bad = {
      ...good,
      sessions: [session, { ...session, id: 's2', name: '' }],
      matchups: [
        { ...matchup, wins: -1 },
        { ...matchup, id: 'm2', sessionId: 'nope' },
        { ...matchup, id: 'm3', myForm: 'axe' },
      ],
    }
    const result = parseBackup(text(bad))
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.errors).toEqual([
      'Session 2: Enter the practice location.',
      'Match-up 1: Must be a whole number, 0 or more.',
      "Match-up 2: its session isn't in the file.",
      'Match-up 3: Choose your form.',
    ])
  })

  it('catches duplicate ids, missing ids and bad opponents', () => {
    const result = parseBackup(
      text({
        ...good,
        sessions: [session, session],
        matchups: [
          { ...matchup, id: undefined },
          { ...matchup, id: 'm9', doubles: undefined },
        ],
        opponents: [{ name: '', rank: 'king', updatedAt: 'x' }],
      }),
    )
    expect(result).toMatchObject({
      ok: false,
      errors: [
        'Session 2: duplicate id.',
        'Match-up 1: missing id or timestamps.',
        'Match-up 2: doubles is missing.',
        "Opponent 1: Enter your opponent's name. Choose a rank.",
      ],
    })
  })

  it('lists at most 5 problems', () => {
    const many = { ...good, sessions: Array.from({ length: 9 }, () => ({})) }
    const result = parseBackup(text(many))
    expect(result.ok === false && result.errors.length).toBe(5)
  })
})

describe('daysBetween', () => {
  it('counts whole days, across months and years', () => {
    expect(daysBetween('2027-01-01', '2027-01-31')).toBe(30)
    expect(daysBetween('2026-12-31', '2027-01-01')).toBe(1)
    expect(daysBetween('2027-03-01', '2027-03-01')).toBe(0)
  })
})
