import { describe, expect, it } from 'vitest'
import type { Matchup, Opponent, Session } from '../data/types'
import { formatDate, toLocalIsoDate } from '../lib/dates'
import {
  defaultMyForm,
  defaultRank,
  defaultSessionType,
  findOpponent,
  lastOpponentForm,
  pastSessionNames,
  totalFights,
} from './defaults'

const session = (over: Partial<Session>): Session => ({
  id: 'x',
  date: '2027-01-01',
  type: 'practice',
  name: 'Park',
  createdAt: '2027-01-01T00:00:00Z',
  updatedAt: '2027-01-01T00:00:00Z',
  ...over,
})

const matchup = (over: Partial<Matchup>): Matchup => ({
  id: 'm',
  sessionId: 's',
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

describe('dates', () => {
  it('uses the local calendar date', () => {
    expect(toLocalIsoDate(new Date(2027, 0, 9, 23, 30))).toBe('2027-01-09')
  })

  it('formats without shifting the day', () => {
    expect(formatDate('2027-01-16')).toBe('Sat, Jan 16, 2027')
  })
})

describe('session defaults', () => {
  it('defaults type to the last used, else practice', () => {
    expect(defaultSessionType([])).toBe('practice')
    expect(
      defaultSessionType([
        session({ type: 'practice', createdAt: '2027-01-01T00:00:00Z' }),
        session({ type: 'event', createdAt: '2027-01-05T00:00:00Z' }),
      ]),
    ).toBe('event')
  })

  it('lists distinct past names of a type, newest first', () => {
    const sessions = [
      session({ name: 'Park', createdAt: '2027-01-01T00:00:00Z' }),
      session({ name: 'Gym', createdAt: '2027-01-03T00:00:00Z' }),
      session({ name: 'Park', createdAt: '2027-01-05T00:00:00Z' }),
      session({
        name: 'Ymir',
        type: 'event',
        createdAt: '2027-01-06T00:00:00Z',
      }),
    ]
    expect(pastSessionNames(sessions, 'practice')).toEqual(['Park', 'Gym'])
    expect(pastSessionNames(sessions, 'event')).toEqual(['Ymir'])
  })
})

describe('match-up defaults', () => {
  const history = [
    matchup({
      opponent: 'Aldric',
      myForm: 'single',
      opponentForm: 'dagger',
      createdAt: '2027-01-01T00:00:00Z',
    }),
    matchup({
      opponent: 'Mira',
      myForm: 'case',
      opponentForm: 'buckler',
      createdAt: '2027-01-02T00:00:00Z',
    }),
  ]

  it('defaults my form to the last used, else single', () => {
    expect(defaultMyForm([])).toBe('single')
    expect(defaultMyForm(history)).toBe('case')
  })

  it("finds an opponent's last form, ignoring case and spaces", () => {
    expect(lastOpponentForm(history, ' aldric ')).toBe('dagger')
    expect(lastOpponentForm(history, 'Nobody')).toBeUndefined()
  })

  it("uses the opponent's current rank, else unknown", () => {
    const opponents: Opponent[] = [
      { name: 'Mira', rank: 'white-scarf', updatedAt: '' },
    ]
    expect(defaultRank(opponents, 'mira')).toBe('white-scarf')
    expect(defaultRank(opponents, 'Aldric')).toBe('unknown')
    expect(findOpponent(opponents, '  ')).toBeUndefined()
  })

  it('totals fights', () => {
    expect(totalFights({ wins: 2, losses: 1, doubles: 3 })).toBe(6)
  })
})
