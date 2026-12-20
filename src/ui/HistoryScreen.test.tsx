import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import { openTrackerDB, type TrackerDB } from '../data/db'
import { createRepository, type Repository } from '../data/repository'
import type { MatchupInput, Session } from '../data/types'

let db: TrackerDB
let repo: Repository
let dbCount = 0
let tick = 0
const clock = () => new Date(Date.UTC(2027, 0, 1, 12, 0, tick++))

const base: MatchupInput = {
  opponent: 'Lord Aldric',
  opponentRank: 'unknown',
  myForm: 'single',
  opponentForm: 'single',
  kind: 'pickup',
}

let practiceJan: Session
let ymir: Session
let practiceMar: Session

beforeEach(async () => {
  db = await openTrackerDB(`history-test-${++dbCount}`)
  repo = createRepository(db, { now: clock })
  practiceJan = await repo.createSession({
    date: '2027-01-12',
    type: 'practice',
    name: 'Park',
  })
  ymir = await repo.createSession({
    date: '2027-02-20',
    type: 'event',
    name: 'Tourney of Ymir',
  })
  practiceMar = await repo.createSession({
    date: '2027-03-02',
    type: 'practice',
    name: 'Gym',
  })
  await repo.createMatchup(practiceJan.id, { ...base, wins: 3, losses: 2 })
  await repo.createMatchup(practiceJan.id, {
    ...base,
    opponent: 'Lady Mira',
    opponentRank: 'white-scarf',
    opponentForm: 'dagger',
  })
  await repo.createMatchup(ymir.id, {
    ...base,
    opponent: 'Lady Mira',
    opponentRank: 'white-scarf',
    kind: 'tournament',
    wins: 1,
    losses: 1,
  })
  await repo.createMatchup(ymir.id, {
    ...base,
    opponent: 'Bran',
    myForm: 'case',
    doubles: 1,
  })
})

afterEach(() => {
  db.close()
  vi.restoreAllMocks()
})

async function openHistory() {
  const user = userEvent.setup()
  render(<App repo={repo} today={() => '2027-03-10'} />)
  await user.click(await screen.findByRole('button', { name: 'History' }))
  await screen.findByRole('heading', { level: 1, name: 'History' })
  return user
}

/** The session rows (the main button of each history item), in order. */
const sessionRows = () =>
  within(screen.getByRole('list', { name: 'Sessions' }))
    .getAllByRole('listitem')
    .filter((li) => li.classList.contains('history-item'))
    .map((li) => within(li).getAllByRole('button')[0])

const summary = () => screen.getByText(/sessions? ·/)

/** Text inside the session list only (the filter dropdowns contain names too). */
const inList = () => within(screen.getByRole('list', { name: 'Sessions' }))

describe('4.3 History', () => {
  it('lists sessions newest first with date, type, name and W-L-D', async () => {
    await openHistory()
    const rows = sessionRows()
    expect(rows.map((r) => r.textContent)).toEqual([
      expect.stringContaining('Gym'),
      expect.stringContaining('Tourney of Ymir'),
      expect.stringContaining('Park'),
    ])
    expect(rows[1]).toHaveTextContent('Sat, Feb 20, 2027 · Event')
    expect(rows[1]).toHaveTextContent('1-1-1')
    expect(rows[2]).toHaveTextContent('3-2-0')
    expect(summary()).toHaveTextContent('3 sessions · 8 fights (4-3-1)')
  })

  it('expands a session to show its match-ups, flagging ones with no fights', async () => {
    const user = await openHistory()
    await user.click(
      screen.getByRole('button', { name: 'Show match-ups for Park' }),
    )
    const toggle = screen.getByRole('button', {
      name: 'Hide match-ups for Park',
    })
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    const list = document.getElementById(toggle.getAttribute('aria-controls')!)!
    const rows = within(list).getAllByRole('button')
    expect(rows[0]).toHaveTextContent('Lord Aldric')
    expect(rows[0]).toHaveTextContent('Single rapier vs Single rapier')
    expect(rows[0]).toHaveTextContent('3-2-0')
    expect(rows[1]).toHaveTextContent('Lady Mira')
    expect(rows[1]).toHaveTextContent('No fights yet')
  })

  it('filters by session type and date range', async () => {
    const user = await openHistory()
    await user.click(screen.getByText('Filters'))
    await user.selectOptions(screen.getByLabelText('Type'), 'practice')
    expect(sessionRows().map((r) => r.textContent)).toEqual([
      expect.stringContaining('Gym'),
      expect.stringContaining('Park'),
    ])

    await user.selectOptions(screen.getByLabelText('Type'), '')
    await user.type(screen.getByLabelText('From'), '2027-02-01')
    await user.type(screen.getByLabelText('To'), '2027-02-28')
    expect(sessionRows()).toHaveLength(1)
    expect(sessionRows()[0]).toHaveTextContent('Tourney of Ymir')
  })

  it('filters by opponent: shows only matching match-ups, expanded, with totals to match', async () => {
    const user = await openHistory()
    await user.click(screen.getByText('Filters'))
    await user.selectOptions(screen.getByLabelText('Opponent'), 'Lady Mira')
    const rows = sessionRows()
    expect(rows).toHaveLength(2) // Gym has no Mira match-ups
    expect(rows[0]).toHaveTextContent('1-1-0') // Ymir, Mira only
    expect(
      screen.getByRole('button', { name: 'Hide match-ups for Park' }),
    ).toBeInTheDocument()
    expect(inList().queryByText('Lord Aldric')).not.toBeInTheDocument()
    expect(summary()).toHaveTextContent('2 sessions · 2 fights (1-1-0)')
  })

  it('filters by rank at the time, my form, their form and kind', async () => {
    const user = await openHistory()
    await user.click(screen.getByText('Filters'))

    await user.selectOptions(screen.getByLabelText('Their rank'), 'white-scarf')
    expect(inList().getAllByText('Lady Mira')).toHaveLength(2)
    await user.selectOptions(screen.getByLabelText('Their rank'), '')

    await user.selectOptions(screen.getByLabelText('My form'), 'case')
    expect(sessionRows()).toHaveLength(1)
    expect(inList().getByText('Bran')).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText('My form'), '')

    await user.selectOptions(screen.getByLabelText('Their form'), 'dagger')
    expect(sessionRows()).toHaveLength(1)
    expect(sessionRows()[0]).toHaveTextContent('Park')
    await user.selectOptions(screen.getByLabelText('Their form'), '')

    await user.selectOptions(screen.getByLabelText('Kind'), 'tournament')
    expect(sessionRows()).toHaveLength(1)
    expect(sessionRows()[0]).toHaveTextContent('Tourney of Ymir')
  })

  it('says when nothing matches, and clears filters', async () => {
    const user = await openHistory()
    await user.click(screen.getByText('Filters'))
    await user.selectOptions(screen.getByLabelText('Type'), 'event')
    await user.selectOptions(screen.getByLabelText('Their form'), 'cloak')
    expect(
      screen.getByText('No sessions match these filters.'),
    ).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(sessionRows()).toHaveLength(3)
  })

  it('opens a session, and Back returns to history with filters kept', async () => {
    const user = await openHistory()
    await user.click(screen.getByText('Filters'))
    await user.selectOptions(screen.getByLabelText('Type'), 'event')
    await user.click(sessionRows()[0])
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Tourney of Ymir' }),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '← History' }))
    await screen.findByRole('heading', { level: 1, name: 'History' })
    expect(screen.getByLabelText('Type')).toHaveValue('event')
    expect(sessionRows()).toHaveLength(1)
  })

  it('opens a match-up for editing', async () => {
    const user = await openHistory()
    await user.click(
      screen.getByRole('button', {
        name: 'Show match-ups for Tourney of Ymir',
      }),
    )
    await user.click(screen.getByRole('button', { name: /Bran/ }))
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Bran' }),
    ).toBeInTheDocument()
    expect(screen.getByLabelText('Doubles')).toHaveValue(1)
  })

  it("edits a session's name, date and type", async () => {
    const user = await openHistory()
    await user.click(sessionRows()[2]) // Park
    await user.click(
      await screen.findByRole('button', { name: 'Edit details' }),
    )
    const form = screen.getByRole('form', { name: 'Edit details' })

    await user.clear(within(form).getByLabelText('Name'))
    await user.click(within(form).getByRole('button', { name: 'Save' }))
    expect(await within(form).findByRole('alert')).toHaveTextContent(
      'Enter the practice location.',
    )

    await user.type(within(form).getByLabelText('Name'), 'Hidden Mountain park')
    await user.click(within(form).getByRole('radio', { name: 'Event' }))
    await user.click(within(form).getByRole('button', { name: 'Save' }))
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'Hidden Mountain park',
      }),
    ).toBeInTheDocument()
    expect(await repo.getSession(practiceJan.id)).toMatchObject({
      name: 'Hidden Mountain park',
      type: 'event',
    })
  })

  it("edits a match-up's opponent name, forms and kind", async () => {
    const user = await openHistory()
    await user.click(
      screen.getByRole('button', {
        name: 'Show match-ups for Tourney of Ymir',
      }),
    )
    await user.click(screen.getByRole('button', { name: /Bran/ }))
    await user.click(
      await screen.findByRole('button', { name: 'Edit details' }),
    )
    const form = screen.getByRole('form', { name: 'Edit details' })
    await user.clear(within(form).getByLabelText('Opponent'))
    await user.type(within(form).getByLabelText('Opponent'), 'Lord Bran')
    await user.selectOptions(
      within(form).getByLabelText('Their form'),
      'buckler',
    )
    await user.click(within(form).getByRole('radio', { name: 'Tournament' }))
    await user.click(within(form).getByRole('button', { name: 'Save' }))

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Lord Bran' }),
    ).toBeInTheDocument()
    const bran = (await repo.listAllMatchups()).find(
      (m) => m.opponent === 'Lord Bran',
    )
    expect(bran).toMatchObject({
      opponentForm: 'buckler',
      kind: 'tournament',
      myForm: 'case',
    })
    expect(await repo.getOpponent('Lord Bran')).toBeDefined() // in autocomplete now
  })

  it("changing the rank on an older match-up doesn't change the current rank", async () => {
    const user = await openHistory()
    await user.click(
      screen.getByRole('button', { name: 'Show match-ups for Park' }),
    )
    await user.click(screen.getByRole('button', { name: /Lady Mira/ })) // Jan, older than Ymir
    await user.selectOptions(
      await screen.findByLabelText('Their rank'),
      'sea-dragon',
    )

    const janMira = (await repo.listMatchups(practiceJan.id)).find(
      (m) => m.opponent === 'Lady Mira',
    )
    await waitFor(async () =>
      expect((await repo.getMatchup(janMira!.id))?.opponentRank).toBe(
        'sea-dragon',
      ),
    )
    expect(await repo.getOpponent('Lady Mira')).toMatchObject({
      rank: 'white-scarf',
    })
  })

  it('deleting from history asks first and returns to history', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    const user = await openHistory()
    await user.click(sessionRows()[0]) // Gym
    await user.click(
      await screen.findByRole('button', { name: 'Delete session' }),
    )
    expect(window.confirm).toHaveBeenCalled()
    await screen.findByRole('heading', { level: 1, name: 'History' })
    expect(sessionRows()).toHaveLength(2)
    expect(await repo.getSession(practiceMar.id)).toBeUndefined()
  })
})

describe('empty history', () => {
  it('says there are no sessions yet', async () => {
    await repo.deleteSession(practiceJan.id)
    await repo.deleteSession(ymir.id)
    await repo.deleteSession(practiceMar.id)
    await openHistory()
    expect(screen.getByText('No sessions yet.')).toBeInTheDocument()
  })
})
