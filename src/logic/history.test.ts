import { describe, expect, it } from 'vitest'
import type { Matchup, Session } from '../data/types'
import {
  buildHistory,
  hasMatchupFilter,
  isFilterEmpty,
  opponentNames,
  sumTallies,
} from './history'

const session = (
  id: string,
  date: string,
  over: Partial<Session> = {},
): Session => ({
  id,
  date,
  type: 'practice',
  name: id,
  createdAt: `${date}T10:00:00Z`,
  updatedAt: `${date}T10:00:00Z`,
  ...over,
})

let n = 0
const matchup = (sessionId: string, over: Partial<Matchup> = {}): Matchup => {
  n++
  return {
    id: `m${n}`,
    sessionId,
    opponent: 'Aldric',
    opponentRank: 'unknown',
    myForm: 'single',
    opponentForm: 'single',
    kind: 'pickup',
    wins: 1,
    losses: 0,
    doubles: 0,
    createdAt: `2027-01-01T00:00:${String(n).padStart(2, '0')}Z`,
    updatedAt: '2027-01-01T00:00:00Z',
    ...over,
  }
}

const practiceJan = session('practice-jan', '2027-01-12')
const ymir = session('ymir', '2027-02-20', { type: 'event' })
const practiceMar = session('practice-mar', '2027-03-02')
const sessions = [practiceJan, ymir, practiceMar]
const matchups = [
  matchup('practice-jan', { opponent: 'Aldric', wins: 3, losses: 2 }),
  matchup('practice-jan', {
    opponent: 'Mira',
    opponentRank: 'white-scarf',
    opponentForm: 'dagger',
    wins: 0,
    losses: 0,
  }),
  matchup('ymir', {
    opponent: 'mira',
    opponentRank: 'white-scarf',
    kind: 'tournament',
    wins: 1,
    losses: 1,
  }),
  matchup('ymir', { opponent: 'Bran', myForm: 'case', doubles: 1, wins: 0 }),
]

const ids = (entries: ReturnType<typeof buildHistory>) =>
  entries.map((e) => e.session.id)

describe('buildHistory', () => {
  it('lists every session newest first, with match-ups in order and totals', () => {
    const h = buildHistory(sessions, matchups)
    expect(ids(h)).toEqual(['practice-mar', 'ymir', 'practice-jan'])
    expect(h[2].matchups.map((m) => m.opponent)).toEqual(['Aldric', 'Mira'])
    expect(h[2].totals).toEqual({ wins: 3, losses: 2, doubles: 0 })
    expect(h[0].matchups).toEqual([]) // empty session still shown
  })

  it('filters by date range, inclusive', () => {
    expect(
      ids(buildHistory(sessions, matchups, { from: '2027-02-20' })),
    ).toEqual(['practice-mar', 'ymir'])
    expect(ids(buildHistory(sessions, matchups, { to: '2027-02-20' }))).toEqual(
      ['ymir', 'practice-jan'],
    )
    expect(
      ids(
        buildHistory(sessions, matchups, {
          from: '2027-02-01',
          to: '2027-02-28',
        }),
      ),
    ).toEqual(['ymir'])
  })

  it('filters by session type', () => {
    expect(ids(buildHistory(sessions, matchups, { type: 'event' }))).toEqual([
      'ymir',
    ])
  })

  it('filters match-ups by opponent (any case) and hides sessions without matches', () => {
    const h = buildHistory(sessions, matchups, { opponent: 'MIRA' })
    expect(ids(h)).toEqual(['ymir', 'practice-jan'])
    expect(
      h.every((e) =>
        e.matchups.every((m) => m.opponent.toLowerCase() === 'mira'),
      ),
    ).toBe(true)
    expect(h[0].totals).toEqual({ wins: 1, losses: 1, doubles: 0 }) // totals follow the filter
  })

  it('filters by rank at the time, forms and kind', () => {
    expect(
      buildHistory(sessions, matchups, { opponentRank: 'white-scarf' }).flatMap(
        (e) => e.matchups,
      ),
    ).toHaveLength(2)
    expect(
      buildHistory(sessions, matchups, { myForm: 'case' }).flatMap((e) =>
        e.matchups.map((m) => m.opponent),
      ),
    ).toEqual(['Bran'])
    expect(
      buildHistory(sessions, matchups, { opponentForm: 'dagger' }).flatMap(
        (e) => e.matchups.map((m) => m.opponent),
      ),
    ).toEqual(['Mira'])
    expect(
      ids(buildHistory(sessions, matchups, { kind: 'tournament' })),
    ).toEqual(['ymir'])
  })

  it('combines filters', () => {
    expect(
      ids(
        buildHistory(sessions, matchups, {
          type: 'practice',
          opponent: 'Mira',
        }),
      ),
    ).toEqual(['practice-jan'])
    expect(
      buildHistory(sessions, matchups, {
        type: 'event',
        opponentForm: 'dagger',
      }),
    ).toEqual([])
  })
})

describe('helpers', () => {
  it('sums tallies', () => {
    expect(sumTallies(matchups)).toEqual({ wins: 4, losses: 3, doubles: 1 })
  })

  it('knows which filters are set', () => {
    expect(isFilterEmpty({})).toBe(true)
    expect(isFilterEmpty({ type: 'event' })).toBe(false)
    expect(hasMatchupFilter({ type: 'event', from: '2027-01-01' })).toBe(false)
    expect(hasMatchupFilter({ kind: 'pickup' })).toBe(true)
  })

  it('lists distinct opponent names alphabetically, first spelling wins', () => {
    expect(opponentNames(matchups)).toEqual(['Aldric', 'Bran', 'Mira'])
  })
})
