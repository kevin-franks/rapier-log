import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import { openTrackerDB, type TrackerDB } from '../data/db'
import { createRepository, type Repository } from '../data/repository'
import type { MatchupInput } from '../data/types'
import { setLastExport } from '../lib/storage'
import { buildBackup } from '../logic/backup'

let db: TrackerDB
let repo: Repository
let dbCount = 0
let downloads: { name: string; text: string }[]

const aldric: MatchupInput = {
  opponent: 'Lord Aldric',
  opponentRank: 'unknown',
  myForm: 'single',
  opponentForm: 'single',
  kind: 'pickup',
}

beforeEach(async () => {
  db = await openTrackerDB(`settings-test-${++dbCount}`)
  repo = createRepository(db)
  localStorage.clear()
  // jsdom can't download: capture the blob and file name instead.
  downloads = []
  const blobs = new Map<string, Blob>()
  vi.spyOn(URL, 'createObjectURL').mockImplementation((b) => {
    const url = `blob:${blobs.size}`
    blobs.set(url, b as Blob)
    return url
  })
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    const blob = blobs.get(this.href)!
    void blob
      .text()
      .then((text) => downloads.push({ name: this.download, text }))
  })
})

afterEach(() => {
  db.close()
  vi.restoreAllMocks()
})

async function openSettings(today = '2027-03-10') {
  const user = userEvent.setup()
  render(<App repo={repo} today={() => today} events={[]} />)
  await user.click(
    await screen.findByRole('button', { name: 'Settings and backup' }),
  )
  await screen.findByRole('heading', { level: 1, name: 'Settings' })
  return user
}

const backupFile = (content: unknown, name = 'sca-tracker-2027-03-01.json') =>
  new File(
    [typeof content === 'string' ? content : JSON.stringify(content)],
    name,
    {
      type: 'application/json',
    },
  )

describe('4.6 Backup', () => {
  it('exports sca-tracker-YYYY-MM-DD.json with all data and a schema version', async () => {
    const s = await repo.createSession({
      date: '2027-03-01',
      type: 'practice',
      name: 'Park',
    })
    await repo.createMatchup(s.id, { ...aldric, wins: 2 })
    const user = await openSettings()

    await user.click(screen.getByRole('button', { name: 'Export backup' }))
    expect(
      await screen.findByText('Exported 1 session, 1 match-up, 1 opponent.'),
    ).toBeInTheDocument()
    await vi.waitFor(() => expect(downloads).toHaveLength(1))
    expect(downloads[0].name).toBe('sca-tracker-2027-03-10.json')
    const file = JSON.parse(downloads[0].text)
    expect(file).toMatchObject({ schemaVersion: 1 })
    expect(file.sessions).toHaveLength(1)
    expect(file.matchups[0]).toMatchObject({ opponent: 'Lord Aldric', wins: 2 })
    expect(file.opponents).toHaveLength(1)
  })

  it('shows the last export date, with a gentle reminder after 30 days', async () => {
    const user = await openSettings('2027-03-10')
    expect(screen.getByText('Last export: never')).toBeInTheDocument()
    expect(screen.getByText(/No backup yet/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Export backup' }))
    expect(
      await screen.findByText(/Last export: .*\(today\)/),
    ).toBeInTheDocument()
    expect(screen.queryByText(/No backup yet/)).not.toBeInTheDocument()
  })

  it('reminds only once 30 days have passed', async () => {
    setLastExport('2027-02-09') // 29 days before
    await openSettings('2027-03-10')
    expect(screen.getByText(/29 days ago/)).toBeInTheDocument()
    expect(screen.queryByText(/over 30 days/)).not.toBeInTheDocument()
  })

  it('shows the reminder at 30 days', async () => {
    setLastExport('2027-02-08')
    await openSettings('2027-03-10')
    expect(screen.getByText(/over 30 days/)).toBeInTheDocument()
  })

  it('rejects an invalid file and says why, without importing', async () => {
    const user = await openSettings()
    await user.upload(
      screen.getByLabelText('Backup file'),
      backupFile({ schemaVersion: 9 }),
    )
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Unsupported backup version 9',
    )
    expect(
      screen.queryByRole('button', { name: 'Import' }),
    ).not.toBeInTheDocument()
  })

  it('merges a backup after confirmation', async () => {
    const mine = await repo.createSession({
      date: '2027-03-05',
      type: 'practice',
      name: 'Mine',
    })
    const otherDb = await openTrackerDB(`settings-other-${dbCount}`)
    const other = createRepository(otherDb)
    await other.createSession({
      date: '2027-03-01',
      type: 'event',
      name: 'From phone',
    })
    const backup = buildBackup(
      await other.exportAll(),
      '2027-03-02T10:00:00.000Z',
    )
    otherDb.close()

    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
    const user = await openSettings()
    await user.upload(screen.getByLabelText('Backup file'), backupFile(backup))
    expect(
      await screen.findByText(/1 session, 0 match-ups, 0 opponents, exported/),
    ).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: /Merge/ })).toBeChecked()

    await user.click(screen.getByRole('button', { name: 'Import' }))
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining('Merge'))
    expect(
      await screen.findByText(
        'Imported: 1 added, 0 updated, 0 already up to date.',
      ),
    ).toBeInTheDocument()
    expect((await repo.listSessions()).map((s) => s.name).sort()).toEqual([
      'From phone',
      'Mine',
    ])
    expect(await repo.getSession(mine.id)).toBeDefined()
  })

  it('replaces all data only after confirming, and does nothing if cancelled', async () => {
    await repo.createSession({
      date: '2027-03-05',
      type: 'practice',
      name: 'Mine',
    })
    const empty = buildBackup(
      { sessions: [], matchups: [], opponents: [] },
      '2027-03-02T10:00:00.000Z',
    )
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    const user = await openSettings()
    await user.upload(screen.getByLabelText('Backup file'), backupFile(empty))
    await user.click(await screen.findByRole('radio', { name: /Replace/ }))

    await user.click(screen.getByRole('button', { name: 'Import' }))
    expect(confirm).toHaveBeenCalledWith(
      expect.stringContaining('Replace ALL data'),
    )
    expect(await repo.listSessions()).toHaveLength(1) // cancelled: untouched

    confirm.mockReturnValue(true)
    await user.click(screen.getByRole('button', { name: 'Import' }))
    expect(await screen.findByText(/Imported: 0 added/)).toBeInTheDocument()
    expect(await repo.listSessions()).toHaveLength(0)
  })
})
