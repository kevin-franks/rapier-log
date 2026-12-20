import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { openTrackerDB, type TrackerDB } from './data/db'
import { createRepository, type Repository } from './data/repository'
import type { MatchupInput } from './data/types'

const TODAY = '2027-01-12'
let db: TrackerDB
let repo: Repository
let dbName: string
let dbCount = 0

// A clock that ticks 1 second per call keeps creation order deterministic.
let tick = 0
const clock = () => new Date(Date.UTC(2027, 0, 1, 12, 0, tick++))

beforeEach(async () => {
  dbName = `app-test-${++dbCount}`
  db = await openTrackerDB(dbName)
  repo = createRepository(db, { now: clock })
})

afterEach(() => {
  db.close()
  vi.restoreAllMocks()
})

function renderApp() {
  const user = userEvent.setup()
  const utils = render(<App repo={repo} today={() => TODAY} />)
  return { user, ...utils }
}

const aldric: MatchupInput = {
  opponent: 'Lord Aldric',
  opponentRank: 'unknown',
  myForm: 'single',
  opponentForm: 'dagger',
  kind: 'pickup',
}

async function startSession(
  user: ReturnType<typeof userEvent.setup>,
  name = 'Hidden Mountain park',
) {
  // Pick Practice explicitly: the type defaults to whatever was used last.
  await user.click(await screen.findByRole('radio', { name: 'Practice' }))
  await user.type(screen.getByLabelText('Practice location'), name)
  await user.click(screen.getByRole('button', { name: 'Start session' }))
  await screen.findByRole('heading', { level: 1, name })
}

async function startMatchup(
  user: ReturnType<typeof userEvent.setup>,
  opponent: string,
) {
  await user.click(await screen.findByRole('button', { name: 'Add match-up' }))
  await user.type(await screen.findByLabelText('Opponent'), opponent)
  await user.click(screen.getByRole('button', { name: 'Start match-up' }))
  await screen.findByRole('heading', { level: 1, name: opponent })
}

describe('4.1 Sessions', () => {
  it('offers to start a session when none exists today', async () => {
    renderApp()
    expect(
      await screen.findByRole('heading', { name: /Start a session/ }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('heading', { name: 'Today' }),
    ).not.toBeInTheDocument()
  })

  it('starts a session with defaults by entering only the name', async () => {
    const { user } = renderApp()
    await startSession(user)
    const [session] = await repo.listSessions()
    expect(session).toMatchObject({
      date: TODAY,
      type: 'practice',
      name: 'Hidden Mountain park',
    })
  })

  it("offers to continue today's session", async () => {
    await repo.createSession({
      date: TODAY,
      type: 'event',
      name: 'Ice Castles',
    })
    await repo.createSession({
      date: '2027-01-01',
      type: 'practice',
      name: 'Old practice',
    })
    const { user } = renderApp()
    await user.click(
      await screen.findByRole('button', { name: /Continue Ice Castles/ }),
    )
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Ice Castles' }),
    ).toBeInTheDocument()
    expect(screen.queryByText(/Old practice/)).not.toBeInTheDocument()
  })

  it('defaults the session type to the last one used', async () => {
    await repo.createSession({
      date: '2027-01-08',
      type: 'event',
      name: 'Twelfth Night',
    })
    renderApp()
    expect(await screen.findByRole('radio', { name: 'Event' })).toBeChecked()
    expect(screen.getByLabelText('Event name')).toBeInTheDocument()
  })

  it('shows a clear message and saves nothing when the name is missing', async () => {
    const { user } = renderApp()
    await user.click(
      await screen.findByRole('button', { name: 'Start session' }),
    )
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Enter the practice location.',
    )
    expect(await repo.listSessions()).toEqual([])
  })

  it('edits session notes during the session', async () => {
    const { user } = renderApp()
    await startSession(user)
    await user.type(
      screen.getByLabelText('Session notes'),
      'Legs gone after an hour',
    )
    await user.tab() // saves on leaving the field
    await screen.findByText('Saved')
    const [session] = await repo.listSessions()
    expect(session.notes).toBe('Legs gone after an hour')
  })

  it('deleting a session asks first, and deletes its match-ups', async () => {
    const s = await repo.createSession({
      date: TODAY,
      type: 'practice',
      name: 'Park',
    })
    await repo.createMatchup(s.id, aldric)
    const confirm = vi
      .spyOn(window, 'confirm')
      .mockReturnValueOnce(false)
      .mockReturnValueOnce(true)
    const { user } = renderApp()
    await user.click(
      await screen.findByRole('button', { name: /Continue Park/ }),
    )

    await user.click(
      await screen.findByRole('button', { name: 'Delete session' }),
    )
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining('1 match-up'))
    expect(await repo.listSessions()).toHaveLength(1) // cancelled

    await user.click(screen.getByRole('button', { name: 'Delete session' }))
    await screen.findByRole('heading', { name: /Start a session/ })
    expect(await repo.listSessions()).toEqual([])
    expect(await repo.listAllMatchups()).toEqual([])
  })
})

describe('4.2 Match-ups and tallies', () => {
  it('starts a match-up by entering only the opponent', async () => {
    const { user } = renderApp()
    await startSession(user)
    await startMatchup(user, 'Lord Aldric')
    const [m] = await repo.listAllMatchups()
    expect(m).toMatchObject({
      opponent: 'Lord Aldric',
      opponentRank: 'unknown',
      myForm: 'single',
      opponentForm: 'single',
      kind: 'pickup',
      wins: 0,
    })
  })

  it("fills in a previous opponent's current rank and last form", async () => {
    const old = await repo.createSession({
      date: '2027-01-01',
      type: 'event',
      name: 'Ice Castles',
    })
    await repo.createMatchup(old.id, {
      ...aldric,
      opponentRank: 'white-scarf',
      opponentForm: 'buckler',
    })
    const { user } = renderApp()
    await startSession(user)
    await user.click(
      await screen.findByRole('button', { name: 'Add match-up' }),
    )
    await user.type(await screen.findByLabelText('Opponent'), 'lord aldric')
    expect(screen.getByLabelText('Their rank')).toHaveValue('white-scarf')
    expect(screen.getByLabelText('Their form')).toHaveValue('buckler')
  })

  it('shows a clear message when the opponent is missing', async () => {
    const { user } = renderApp()
    await startSession(user)
    await user.click(
      await screen.findByRole('button', { name: 'Add match-up' }),
    )
    await user.click(
      await screen.findByRole('button', { name: 'Start match-up' }),
    )
    expect(await screen.findByRole('alert')).toHaveTextContent(
      "Enter your opponent's name.",
    )
    expect(await repo.listAllMatchups()).toEqual([])
  })

  it('links the rank field to the Order of Precedence', async () => {
    const { user } = renderApp()
    await startSession(user)
    await user.click(
      await screen.findByRole('button', { name: 'Add match-up' }),
    )
    expect(
      await screen.findByRole('link', { name: /Order of Precedence/ }),
    ).toHaveAttribute('href', 'https://op.atlantia.sca.org/')
  })

  it('each tap adds one fight and is saved immediately', async () => {
    const { user } = renderApp()
    await startSession(user)
    await startMatchup(user, 'Lord Aldric')
    await user.click(screen.getByRole('button', { name: 'Add a win' }))
    await user.click(screen.getByRole('button', { name: 'Add a win' }))
    await user.click(screen.getByRole('button', { name: 'Add a loss' }))
    await user.click(screen.getByRole('button', { name: 'Add a double' }))

    await waitFor(() => expect(screen.getByLabelText('Wins')).toHaveValue(2))
    expect(screen.getByLabelText('Losses')).toHaveValue(1)
    expect(screen.getByLabelText('Doubles')).toHaveValue(1)
    const [m] = await repo.listAllMatchups()
    expect(m).toMatchObject({ wins: 2, losses: 1, doubles: 1 })
  })

  it('corrects a tally by decreasing or typing a number, never below 0', async () => {
    const { user } = renderApp()
    await startSession(user)
    await startMatchup(user, 'Lord Aldric')
    const remove = screen.getByRole('button', { name: 'Remove a loss' })
    expect(remove).toBeDisabled() // already 0

    await user.click(screen.getByRole('button', { name: 'Add a loss' }))
    await waitFor(() => expect(remove).toBeEnabled())
    await user.click(remove)
    await waitFor(() => expect(screen.getByLabelText('Losses')).toHaveValue(0))

    const wins = screen.getByLabelText('Wins')
    await user.clear(wins)
    await user.type(wins, '7{Enter}')
    await waitFor(async () =>
      expect((await repo.listAllMatchups())[0].wins).toBe(7),
    )
  })

  it('"Same opponent, new forms" starts a new match-up pre-filled with the opponent', async () => {
    const { user } = renderApp()
    await startSession(user)
    await startMatchup(user, 'Lord Aldric')
    await user.click(
      screen.getByRole('button', { name: 'Same opponent, new forms' }),
    )
    expect(await screen.findByLabelText('Opponent')).toHaveValue('Lord Aldric')
    await user.selectOptions(screen.getByLabelText('My form'), 'case')
    await user.click(screen.getByRole('button', { name: 'Start match-up' }))
    await screen.findByRole('heading', { level: 1, name: 'Lord Aldric' })

    const all = await repo.listAllMatchups()
    expect(all).toHaveLength(2)
    expect(new Set(all.map((m) => m.sessionId)).size).toBe(1)
    expect(all.map((m) => m.myForm).sort()).toEqual(['case', 'single'])
  })

  it('"Next opponent" returns to an empty match-up form in the same session', async () => {
    const { user } = renderApp()
    await startSession(user)
    await startMatchup(user, 'Lord Aldric')
    await user.click(screen.getByRole('button', { name: 'Next opponent' }))
    expect(await screen.findByLabelText('Opponent')).toHaveValue('')
    await user.type(screen.getByLabelText('Opponent'), 'Lady Mira')
    await user.click(screen.getByRole('button', { name: 'Start match-up' }))
    await screen.findByRole('heading', { level: 1, name: 'Lady Mira' })
    const all = await repo.listAllMatchups()
    expect(new Set(all.map((m) => m.sessionId)).size).toBe(1)
  })

  it("changing an opponent's rank updates future match-ups but not past ones", async () => {
    const old = await repo.createSession({
      date: '2027-01-01',
      type: 'event',
      name: 'Ice Castles',
    })
    const past = await repo.createMatchup(old.id, aldric)
    const { user } = renderApp()
    await startSession(user)
    await startMatchup(user, 'Lord Aldric')
    await user.selectOptions(screen.getByLabelText('Their rank'), 'sea-dragon')

    await waitFor(async () =>
      expect(await repo.getOpponent('Lord Aldric')).toMatchObject({
        rank: 'sea-dragon',
      }),
    )
    expect((await repo.getMatchup(past.id))?.opponentRank).toBe('unknown')
  })

  it('saves what worked, what did not, and free-form notes', async () => {
    const { user } = renderApp()
    await startSession(user)
    await startMatchup(user, 'Lord Aldric')
    await user.type(screen.getByLabelText('What worked'), 'Low line feints')
    await user.type(screen.getByLabelText("What didn't"), 'Dropping my guard')
    await user.type(
      screen.getByLabelText('Notes'),
      'He switched to dagger halfway',
    )
    await user.tab()
    await waitFor(async () =>
      expect((await repo.listAllMatchups())[0]).toMatchObject({
        worked: 'Low line feints',
        didnt: 'Dropping my guard',
        notes: 'He switched to dagger halfway',
      }),
    )
  })

  it('flags match-ups with no fights on the session screen', async () => {
    const s = await repo.createSession({
      date: TODAY,
      type: 'practice',
      name: 'Park',
    })
    const fought = await repo.createMatchup(s.id, {
      ...aldric,
      wins: 2,
      losses: 1,
    })
    await repo.createMatchup(s.id, { ...aldric, opponent: 'Lady Mira' })
    const { user } = renderApp()
    await user.click(
      await screen.findByRole('button', { name: /Continue Park/ }),
    )

    const list = await screen.findByRole('list')
    const rows = within(list).getAllByRole('button')
    expect(rows[0]).toHaveTextContent(`${fought.opponent}`)
    expect(rows[0]).toHaveTextContent('2-1-0')
    expect(rows[1]).toHaveTextContent('Lady Mira')
    expect(rows[1]).toHaveTextContent('No fights yet')
  })

  it('deleting a match-up asks first', async () => {
    const s = await repo.createSession({
      date: TODAY,
      type: 'practice',
      name: 'Park',
    })
    await repo.createMatchup(s.id, aldric)
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    const { user } = renderApp()
    await user.click(
      await screen.findByRole('button', { name: /Continue Park/ }),
    )
    await user.click(await screen.findByRole('button', { name: /Lord Aldric/ }))
    await user.click(
      await screen.findByRole('button', { name: 'Delete match-up' }),
    )
    expect(window.confirm).toHaveBeenCalled()
    await screen.findByText('No match-ups yet.')
    expect(await repo.listAllMatchups()).toEqual([])
  })

  it('all data survives closing and reopening the app', async () => {
    const first = renderApp()
    await startSession(first.user)
    await startMatchup(first.user, 'Lord Aldric')
    await first.user.click(screen.getByRole('button', { name: 'Add a win' }))
    await waitFor(() => expect(screen.getByLabelText('Wins')).toHaveValue(1))
    first.unmount()
    db.close()

    db = await openTrackerDB(dbName)
    repo = createRepository(db, { now: clock })
    const { user } = renderApp()
    await user.click(
      await screen.findByRole('button', {
        name: /Continue Hidden Mountain park/,
      }),
    )
    expect(await screen.findByText('1-0-0')).toBeInTheDocument()
  })
})
