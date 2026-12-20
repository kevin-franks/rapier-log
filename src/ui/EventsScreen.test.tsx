import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import App from '../App'
import { openTrackerDB, type TrackerDB } from '../data/db'
import { createRepository, type Repository } from '../data/repository'
import type { SCAEvent } from '../logic/calendar'
import { eventNameSuggestions } from '../logic/defaults'
import { formatDateRange } from '../lib/dates'

const TODAY = '2027-01-09'
const events: SCAEvent[] = [
  {
    start: '2026-12-11',
    end: '2026-12-13',
    name: 'Yule Toy Tourney',
    location: 'Pickens SC',
    royals: 'Q K',
  },
  {
    start: '2027-01-08',
    end: '2027-01-09',
    name: 'Twelfth Night 2027',
    location: 'New Bern NC (Atlantia)',
    royals: 'Q K',
  },
  {
    start: '2027-01-15',
    end: '2027-01-17',
    name: 'Nottinghill Coill Baronial Birthday',
    location: 'Bennteritsville SC',
    royals: '',
  },
  {
    start: '2027-02-19',
    end: '2027-02-21',
    name: 'Tourney of Ymir 52',
    location: 'Elbefre NC',
    royals: 'Q K Pr P',
  },
]

let db: TrackerDB
let repo: Repository
let dbCount = 0

beforeEach(async () => {
  db = await openTrackerDB(`events-test-${++dbCount}`)
  repo = createRepository(db)
})

afterEach(() => db.close())

function renderApp(list: SCAEvent[] = events) {
  const user = userEvent.setup()
  render(<App repo={repo} today={() => TODAY} events={list} />)
  return user
}

describe('4.5 Upcoming events', () => {
  it('shows events from today forward with dates, name, location and royals', async () => {
    const user = renderApp()
    await user.click(
      await screen.findByRole('button', { name: 'Upcoming events' }),
    )
    const items = within(
      screen.getByRole('list', { name: 'Upcoming events' }),
    ).getAllByRole('listitem')

    expect(
      items.map((li) => li.querySelector('.event-name')?.textContent),
    ).toEqual([
      'Twelfth Night 2027', // ends today: still shown
      'Nottinghill Coill Baronial Birthday',
      'Tourney of Ymir 52',
    ])
    expect(items[0]).toHaveTextContent('Fri, Jan 8 – Sat, Jan 9, 2027')
    expect(items[0]).toHaveTextContent('happening now')
    expect(items[0]).toHaveTextContent('New Bern NC (Atlantia)')
    expect(items[0]).toHaveTextContent('Royals: Queen, King')
    expect(items[1]).not.toHaveTextContent('Royals')
    expect(items[2]).toHaveTextContent('Royals: Queen, King, Prince, Princess')
  })

  it('says when the calendar has nothing upcoming', async () => {
    const user = renderApp([events[0]])
    await user.click(
      await screen.findByRole('button', { name: 'Upcoming events' }),
    )
    expect(
      screen.getByText('No upcoming events in the calendar.'),
    ).toBeInTheDocument()
  })

  it('feeds event names into the session name autocomplete', async () => {
    await repo.createSession({
      date: '2026-12-05',
      type: 'event',
      name: 'Unevent 2026',
    })
    const user = renderApp()
    await user.click(await screen.findByRole('radio', { name: 'Event' }))
    const input = screen.getByLabelText('Event name')
    const options = [
      ...document
        .getElementById(input.getAttribute('list')!)!
        .querySelectorAll('option'),
    ].map((o) => o.value)
    expect(options).toEqual([
      'Twelfth Night 2027', // happening today, first
      'Unevent 2026', // used before
      'Nottinghill Coill Baronial Birthday',
      'Tourney of Ymir 52',
    ])
    expect(options).not.toContain('Yule Toy Tourney') // ended more than 2 weeks ago
  })

  it('keeps practice suggestions to past practice locations', async () => {
    await repo.createSession({
      date: '2026-12-05',
      type: 'practice',
      name: 'Park',
    })
    const user = renderApp()
    await user.click(await screen.findByRole('radio', { name: 'Practice' }))
    const input = screen.getByLabelText('Practice location')
    const options = [
      ...document
        .getElementById(input.getAttribute('list')!)!
        .querySelectorAll('option'),
    ].map((o) => o.value)
    expect(options).toEqual(['Park'])
  })
})

describe('helpers', () => {
  it('formats date ranges', () => {
    expect(formatDateRange('2027-01-08', '2027-01-09')).toBe(
      'Fri, Jan 8 – Sat, Jan 9, 2027',
    )
    expect(formatDateRange('2027-03-06', '2027-03-06')).toBe('Sat, Mar 6, 2027')
    expect(formatDateRange('2026-12-30', '2027-01-02')).toBe(
      'Wed, Dec 30, 2026 – Sat, Jan 2, 2027',
    )
  })

  it('includes events that ended up to 2 weeks ago, for logging late', () => {
    expect(eventNameSuggestions([], events, '2026-12-27')).toContain(
      'Yule Toy Tourney',
    )
    expect(eventNameSuggestions([], events, '2026-12-28')).not.toContain(
      'Yule Toy Tourney',
    )
  })
})
