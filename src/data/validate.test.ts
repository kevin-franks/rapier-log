import { describe, expect, it } from 'vitest'
import type { MatchupInput } from './types'
import {
  assertValid,
  isIsoDate,
  isTally,
  validateMatchup,
  validateOpponent,
  validateSession,
  ValidationError,
} from './validate'

const goodMatchup: MatchupInput = {
  opponent: 'Lord Aldric',
  opponentRank: 'unknown',
  myForm: 'single',
  opponentForm: 'dagger',
  kind: 'pickup',
}

describe('isIsoDate', () => {
  it('accepts real dates', () => {
    expect(isIsoDate('2027-01-08')).toBe(true)
    expect(isIsoDate('2028-02-29')).toBe(true) // leap year
  })

  it('rejects impossible or badly formatted dates', () => {
    expect(isIsoDate('2027-02-30')).toBe(false)
    expect(isIsoDate('2027-1-8')).toBe(false)
    expect(isIsoDate('')).toBe(false)
    expect(isIsoDate(undefined)).toBe(false)
  })
})

describe('isTally', () => {
  it('accepts whole numbers 0 and up', () => {
    expect(isTally(0)).toBe(true)
    expect(isTally(12)).toBe(true)
  })

  it('rejects negatives, fractions and non-numbers', () => {
    expect(isTally(-1)).toBe(false)
    expect(isTally(1.5)).toBe(false)
    expect(isTally('3')).toBe(false)
    expect(isTally(Number.NaN)).toBe(false)
  })
})

describe('validateSession', () => {
  it('passes a complete session', () => {
    expect(
      validateSession({
        date: '2027-01-08',
        type: 'event',
        name: 'Twelfth Night',
      }),
    ).toEqual({})
  })

  it('reports each problem with a clear message', () => {
    const errors = validateSession({
      date: 'nope',
      type: 'party' as never,
      name: '  ',
    })
    expect(Object.keys(errors).sort()).toEqual(['date', 'name', 'type'])
  })

  it('words the name message for the session type', () => {
    expect(
      validateSession({ date: '2027-01-08', type: 'event', name: '' }).name,
    ).toMatch(/event name/)
    expect(
      validateSession({ date: '2027-01-08', type: 'practice', name: '' }).name,
    ).toMatch(/practice location/)
  })
})

describe('validateMatchup', () => {
  it('passes a complete match-up, with or without tallies', () => {
    expect(validateMatchup(goodMatchup)).toEqual({})
    expect(
      validateMatchup({ ...goodMatchup, wins: 3, losses: 0, doubles: 1 }),
    ).toEqual({})
  })

  it('requires an opponent name', () => {
    expect(
      validateMatchup({ ...goodMatchup, opponent: ' ' }).opponent,
    ).toBeDefined()
  })

  it('rejects unknown forms, ranks and kinds', () => {
    const errors = validateMatchup({
      ...goodMatchup,
      myForm: 'longsword' as never,
      opponentForm: 'axe' as never,
      opponentRank: 'duke' as never,
      kind: 'melee' as never,
    })
    expect(Object.keys(errors).sort()).toEqual([
      'kind',
      'myForm',
      'opponentForm',
      'opponentRank',
    ])
  })

  it('rejects invalid tallies', () => {
    expect(validateMatchup({ ...goodMatchup, wins: -1 }).wins).toBeDefined()
    expect(
      validateMatchup({ ...goodMatchup, doubles: 0.5 }).doubles,
    ).toBeDefined()
  })
})

describe('validateOpponent', () => {
  it('needs a name and a valid rank', () => {
    expect(validateOpponent('Lady Mira', 'white-scarf')).toEqual({})
    expect(Object.keys(validateOpponent('', 'knight')).sort()).toEqual([
      'opponent',
      'opponentRank',
    ])
  })
})

describe('assertValid', () => {
  it('throws a ValidationError carrying the field messages', () => {
    expect(() => assertValid({})).not.toThrow()
    try {
      assertValid({ name: 'Enter the event name.' })
      expect.unreachable()
    } catch (e) {
      expect(e).toBeInstanceOf(ValidationError)
      expect((e as ValidationError).fields).toEqual({
        name: 'Enter the event name.',
      })
    }
  })
})
