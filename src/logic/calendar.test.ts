import { describe, expect, it } from 'vitest'
import {
  CalendarParseError,
  findStartYear,
  parseCalendar,
  royalsLabel,
  splitRow,
  stripWikilinks,
  upcomingEvents,
} from './calendar'

// Shaped like the real vault note: intro line with years, a table with
// escaped pipes in wikilinks, em-dash ranges and "—" for empty cells.
const note = `---
type: reference
---
# Atlantia Calendar

Kingdom event list, Oct 2026 – Nov 2027. Events go in [[Events.base|the Events table]].

| Key           | Event                                   | Location              | Details  |
| ------------- | --------------------------------------- | --------------------- | -------- |
| 10-13 — 10-18 | The Anarchy: Stephen vs Matilda         | Harmony NC (Atlantia) | Q K      |
| 12-30 — 01-02 | New Year Revel                          | Somewhere VA          | —        |
| 01-08 — 01-09 | [[Atlantian Twelfth Night\\|Twelfth Night 2027]] | New Bern NC (Atlantia) | Q K |
| 02-19 — 02-21 | [[Tourney of Ymir 52]]                  | Elbefre NC            | Q K Pr P |
| 11-06 — 11-06 | Fall Crown Tournament (TBA)             | (Atlantia)            | —        |
`

describe('splitRow', () => {
  it('splits on pipes but keeps escaped pipes inside a cell', () => {
    expect(splitRow('| a | [[x\\|y]] | c |')).toEqual(['a', '[[x|y]]', 'c'])
  })
})

describe('stripWikilinks', () => {
  it('uses the shown text, or the target', () => {
    expect(
      stripWikilinks('[[Atlantian Twelfth Night|Twelfth Night 2027]]'),
    ).toBe('Twelfth Night 2027')
    expect(stripWikilinks('[[Tourney of Ymir 52]]')).toBe('Tourney of Ymir 52')
    expect(stripWikilinks('Plain name')).toBe('Plain name')
  })
})

describe('parseCalendar', () => {
  const events = parseCalendar(note)

  it('finds the start year in the intro text, not the table', () => {
    expect(findStartYear(note)).toBe(2026)
  })

  it('parses every event row and skips header and divider', () => {
    expect(events.map((e) => e.name)).toEqual([
      'The Anarchy: Stephen vs Matilda',
      'New Year Revel',
      'Twelfth Night 2027',
      'Tourney of Ymir 52',
      'Fall Crown Tournament (TBA)',
    ])
  })

  it('infers years, rolling over at the new year and across a range', () => {
    expect(events.map((e) => [e.start, e.end])).toEqual([
      ['2026-10-13', '2026-10-18'],
      ['2026-12-30', '2027-01-02'],
      ['2027-01-08', '2027-01-09'],
      ['2027-02-19', '2027-02-21'],
      ['2027-11-06', '2027-11-06'],
    ])
  })

  it('keeps location and royals, turning "—" into empty', () => {
    expect(events[0]).toMatchObject({
      location: 'Harmony NC (Atlantia)',
      royals: 'Q K',
    })
    expect(events[1].royals).toBe('')
    expect(events[3].royals).toBe('Q K Pr P')
  })

  it('accepts an explicit start year, and errors without one', () => {
    expect(parseCalendar(note, 2030)[0].start).toBe('2030-10-13')
    expect(() => parseCalendar('| 01-01 — 01-01 | X | Y | — |')).toThrow(
      CalendarParseError,
    )
  })
})

describe('upcomingEvents', () => {
  it('keeps events that have not ended, soonest first', () => {
    const events = parseCalendar(note)
    expect(upcomingEvents(events, '2027-01-09').map((e) => e.name)).toEqual([
      'Twelfth Night 2027', // ends today, still upcoming
      'Tourney of Ymir 52',
      'Fall Crown Tournament (TBA)',
    ])
  })
})

describe('royalsLabel', () => {
  it('spells out the codes', () => {
    expect(royalsLabel('Q K Pr P')).toBe('Queen, King, Prince, Princess')
    expect(royalsLabel('')).toBe('')
    expect(royalsLabel('Q X')).toBe('Queen, X')
  })
})
