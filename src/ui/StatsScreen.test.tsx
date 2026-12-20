import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import App from '../App'
import { openTrackerDB, type TrackerDB } from '../data/db'
import { createRepository, type Repository } from '../data/repository'
import type { MatchupInput } from '../data/types'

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

beforeEach(async () => {
  db = await openTrackerDB(`stats-test-${++dbCount}`)
  repo = createRepository(db, { now: clock })
})

afterEach(() => db.close())

async function seed() {
  const dec = await repo.createSession({
    date: '2026-12-05',
    type: 'practice',
    name: 'Old',
  })
  const jan = await repo.createSession({
    date: '2027-01-12',
    type: 'practice',
    name: 'Park',
  })
  const ymir = await repo.createSession({
    date: '2027-02-20',
    type: 'event',
    name: 'Ymir',
  })
  await repo.createMatchup(dec.id, { ...base, wins: 9 })
  await repo.createMatchup(jan.id, { ...base, wins: 3, losses: 2 })
  await repo.createMatchup(jan.id, {
    ...base,
    opponent: 'Lady Mira',
    opponentRank: 'white-scarf',
    opponentForm: 'dagger',
    wins: 1,
    losses: 3,
  })
  await repo.createMatchup(jan.id, { ...base, opponent: 'Not Fought' }) // 0 fights
  await repo.createMatchup(ymir.id, {
    ...base,
    opponent: 'Lady Mira',
    opponentRank: 'white-scarf',
    wins: 1,
    losses: 1,
  })
  await repo.createMatchup(ymir.id, {
    ...base,
    opponent: 'Bran',
    opponentRank: 'defense',
    myForm: 'case',
    doubles: 2,
  })
}

async function openStats() {
  const user = userEvent.setup()
  render(<App repo={repo} today={() => '2027-03-10'} />)
  await user.click(await screen.findByRole('button', { name: 'Stats' }))
  await screen.findByRole('heading', { level: 1, name: 'Stats' })
  return user
}

/** Rows of the table under a section heading, as arrays of cell text. */
function tableRows(heading: string) {
  const table = screen.getByRole('table', { name: heading })
  return within(table)
    .getAllByRole('row')
    .slice(1)
    .map((row) => [...row.querySelectorAll('th, td')].map((c) => c.textContent))
}

const tile = (label: string) =>
  screen.getByText(label, { selector: '.tile-label' }).previousElementSibling
    ?.textContent

describe('4.4 Stats', () => {
  it('defaults to this year: total fights and win/loss/double %', async () => {
    await seed()
    await openStats()
    expect(screen.getByRole('button', { name: 'This year' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(tile('Fights')).toBe('13') // December's 9 wins are last year
    expect(tile('Win')).toBe('38%')
    expect(tile('Loss')).toBe('46%')
    expect(tile('Double')).toBe('15%')
    expect(screen.getByText(/5-6-2 \(W-L-D\)/)).toBeInTheDocument()
  })

  it('compares practice and event', async () => {
    await seed()
    await openStats()
    expect(tableRows('Practice vs event')).toEqual([
      ['Practice', '9', '4-5-0', '44%'],
      ['Event small sample', '4', '1-1-2', '25%'],
    ])
  })

  it('shows win % by my form and by their form', async () => {
    await seed()
    await openStats()
    expect(tableRows('By my form')).toEqual([
      ['Single rapier', '11', '5-6-0', '45%'],
      ['Case small sample', '2', '0-0-2', '0%'],
    ])
    expect(tableRows('By their form').map((r) => r[0])).toEqual([
      'Single rapier',
      'Rapier & dagger small sample',
    ])
  })

  it('shows win % and fights against Order of Defense, White Scarves and Sea Dragons', async () => {
    await seed()
    await openStats()
    expect(tableRows('Against ranks')).toEqual([
      ['Order of Defense small sample', '2', '0-0-2', '0%'],
      ['White Scarf', '6', '2-4-0', '33%'],
      ['Sea Dragon', '0', '0-0-0', '–'],
    ])
  })

  it('shows fights per month with White Scarf fights, as a chart and a table', async () => {
    await seed()
    const user = await openStats()
    const chart = screen.getByRole('list', { name: 'Fights per month' })
    expect(
      within(chart).getByLabelText('Jan 2027: 9 fights, 4 vs White Scarves'),
    ).toBeInTheDocument()
    expect(
      within(chart).getByLabelText('Feb 2027: 4 fights, 2 vs White Scarves'),
    ).toBeInTheDocument()
    expect(screen.getByRole('list', { name: 'Legend' })).toHaveTextContent(
      'vs White Scarves',
    )

    await user.click(screen.getByRole('button', { name: 'Show table' }))
    expect(tableRows('Fights per month')).toEqual([
      ['Jan 2027', '9', '4'],
      ['Feb 2027', '4', '2'],
    ])
  })

  it('lists most-fought opponents, leaving out match-ups with 0 fights', async () => {
    await seed()
    await openStats()
    expect(tableRows('Most-fought opponents')).toEqual([
      ['Lady Mira', '6', '2-4-0', '33%'],
      ['Lord Aldric', '5', '3-2-0', '60%'],
      ['Bran small sample', '2', '0-0-2', '0%'],
    ])
    expect(screen.queryByText('Not Fought')).not.toBeInTheDocument()
  })

  it('filters by period and type', async () => {
    await seed()
    const user = await openStats()
    await user.click(screen.getByRole('button', { name: 'All time' }))
    expect(tile('Fights')).toBe('22')
    await user.selectOptions(screen.getByLabelText('Type'), 'event')
    expect(tile('Fights')).toBe('4')
    await user.click(screen.getByRole('button', { name: 'This year' }))
    expect(screen.getByLabelText('Type')).toHaveValue('event') // type kept
    await user.selectOptions(screen.getByLabelText('Type'), '')
    await user.type(screen.getByLabelText('To'), '2027-01-31')
    expect(tile('Fights')).toBe('9')
  })

  it('marks the overall figure as a small sample under 5 fights', async () => {
    const s = await repo.createSession({
      date: '2027-03-01',
      type: 'practice',
      name: 'Gym',
    })
    await repo.createMatchup(s.id, { ...base, wins: 2, losses: 1 })
    await openStats()
    expect(screen.getByRole('heading', { name: /Overall/ })).toHaveTextContent(
      'small sample',
    )
  })

  it('says when there are no fights in the period', async () => {
    await openStats()
    expect(
      screen.getByText('No fights in this period yet.'),
    ).toBeInTheDocument()
  })
})
