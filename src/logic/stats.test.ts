import { describe, expect, it } from 'vitest'
import type { Matchup, Session } from '../data/types'
import { computeStats, statLine, thisYear } from './stats'

const session = (
  id: string,
  date: string,
  type: Session['type'] = 'practice',
): Session => ({
  id,
  date,
  type,
  name: id,
  createdAt: `${date}T10:00:00Z`,
  updatedAt: `${date}T10:00:00Z`,
})

let n = 0
const matchup = (sessionId: string, over: Partial<Matchup>): Matchup => ({
  id: `m${++n}`,
  sessionId,
  opponent: 'Aldric',
  opponentRank: 'unknown',
  myForm: 'single',
  opponentForm: 'single',
  kind: 'pickup',
  wins: 0,
  losses: 0,
  doubles: 0,
  createdAt: '2027-01-01T00:00:00Z',
  updatedAt: '2027-01-01T00:00:00Z',
  ...over,
})

const sessions = [
  session('dec', '2026-12-05'),
  session('jan', '2027-01-12'),
  session('ymir', '2027-02-20', 'event'),
  session('apr', '2027-04-02'),
]
const matchups = [
  matchup('dec', { wins: 9 }), // last year
  matchup('jan', { opponent: 'Aldric', wins: 3, losses: 2 }),
  matchup('jan', {
    opponent: 'Mira',
    opponentRank: 'white-scarf',
    opponentForm: 'dagger',
    wins: 1,
    losses: 3,
  }),
  matchup('jan', { opponent: 'Nobody', wins: 0 }), // 0 fights: ignored
  matchup('ymir', {
    opponent: 'mira',
    opponentRank: 'white-scarf',
    kind: 'tournament',
    wins: 1,
    losses: 1,
  }),
  matchup('ymir', {
    opponent: 'Bran',
    opponentRank: 'defense',
    myForm: 'case',
    doubles: 2,
    losses: 1,
  }),
  matchup('apr', { opponent: 'Bran', opponentRank: 'sea-dragon', wins: 2 }),
]

describe('statLine', () => {
  it('computes whole-number percentages, doubles counted as fights', () => {
    expect(statLine({ wins: 1, losses: 1, doubles: 1 })).toMatchObject({
      fights: 3,
      winPct: 33,
      lossPct: 33,
      doublePct: 33,
      smallSample: true,
    })
    expect(statLine({ wins: 0, losses: 0, doubles: 0 }).winPct).toBe(0)
    expect(statLine({ wins: 4, losses: 1, doubles: 0 })).toMatchObject({
      winPct: 80,
      smallSample: false, // 5 fights is enough
    })
  })
})

describe('computeStats', () => {
  const stats = computeStats(sessions, matchups, thisYear('2027-06-01'))

  it('defaults to this year and counts per fight', () => {
    expect(thisYear('2027-06-01')).toEqual({ from: '2027-01-01' })
    expect(stats.overall).toMatchObject({
      wins: 7,
      losses: 7,
      doubles: 2,
      fights: 16,
      winPct: 44,
    })
  })

  it('compares practice and event', () => {
    expect(stats.byType.map((r) => [r.key, r.fights, r.winPct])).toEqual([
      ['practice', 11, 55],
      ['event', 5, 20],
    ])
  })

  it('breaks down by my form and their form, skipping forms never fought', () => {
    expect(stats.byMyForm.map((r) => [r.key, r.fights])).toEqual([
      ['single', 13],
      ['case', 3],
    ])
    expect(stats.byOpponentForm.map((r) => [r.key, r.fights])).toEqual([
      ['single', 12],
      ['dagger', 4],
    ])
  })

  it('reports each rank at the time, even with no fights', () => {
    expect(
      stats.byRank.map((r) => [r.key, r.fights, r.winPct, r.smallSample]),
    ).toEqual([
      ['defense', 3, 0, true],
      ['white-scarf', 6, 33, false],
      ['sea-dragon', 2, 100, true],
    ])
  })

  it('counts fights per month with gaps filled, and White Scarf fights', () => {
    expect(stats.byMonth).toEqual([
      { month: '2027-01', fights: 9, vsWhiteScarf: 4 },
      { month: '2027-02', fights: 5, vsWhiteScarf: 2 },
      { month: '2027-03', fights: 0, vsWhiteScarf: 0 },
      { month: '2027-04', fights: 2, vsWhiteScarf: 0 },
    ])
  })

  it('ranks opponents by fights, merging spellings, leaving out 0-fight match-ups', () => {
    expect(
      stats.topOpponents.map((o) => [
        o.name,
        o.fights,
        o.wins,
        o.losses,
        o.doubles,
      ]),
    ).toEqual([
      ['Mira', 6, 2, 4, 0],
      ['Aldric', 5, 3, 2, 0],
      ['Bran', 5, 2, 1, 2],
    ])
    expect(computeStats(sessions, matchups, {}, 2).topOpponents).toHaveLength(2)
  })

  it('filters by date range and session type', () => {
    expect(computeStats(sessions, matchups, {}).overall.fights).toBe(25)
    expect(
      computeStats(sessions, matchups, { from: '2027-02-01', to: '2027-02-28' })
        .overall.fights,
    ).toBe(5)
    expect(
      computeStats(sessions, matchups, { type: 'event' }).overall.fights,
    ).toBe(5)
  })

  it('handles no data', () => {
    const empty = computeStats([], [])
    expect(empty.overall).toMatchObject({ fights: 0, smallSample: true })
    expect(empty.byMonth).toEqual([])
    expect(empty.topOpponents).toEqual([])
    expect(empty.byRank.every((r) => r.fights === 0)).toBe(true)
  })
})
