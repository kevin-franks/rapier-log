import { useState, type ChangeEvent } from 'react'
import type { View } from '../App'
import { formatDate } from '../lib/dates'
import { downloadTextFile, getLastExport, setLastExport } from '../lib/storage'
import {
  backupFileName,
  buildBackup,
  daysBetween,
  parseBackup,
  REMIND_AFTER_DAYS,
  type Backup,
} from '../logic/backup'
import { Field } from './Field'
import { useRepo } from './RepoContext'

interface Props {
  today: string
  navigate: (view: View) => void
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

const contents = (b: Pick<Backup, 'sessions' | 'matchups' | 'opponents'>) =>
  `${plural(b.sessions.length, 'session')}, ${plural(b.matchups.length, 'match-up')}, ${plural(b.opponents.length, 'opponent')}`

/** Backup export and import (SPEC 4.6). */
export function SettingsScreen({ today, navigate }: Props) {
  const repo = useRepo()
  const [lastExport, setLastExportState] = useState(getLastExport)
  const [exportMessage, setExportMessage] = useState('')

  const [file, setFile] = useState<{ name: string; backup: Backup }>()
  const [errors, setErrors] = useState<string[]>([])
  const [mode, setMode] = useState<'merge' | 'replace'>('merge')
  const [importMessage, setImportMessage] = useState('')

  const daysSince = lastExport ? daysBetween(lastExport, today) : undefined
  const remind = daysSince === undefined || daysSince >= REMIND_AFTER_DAYS

  async function exportNow() {
    const data = await repo.exportAll()
    const backup = buildBackup(data, new Date().toISOString())
    downloadTextFile(backupFileName(today), JSON.stringify(backup, null, 2))
    setLastExport(today)
    setLastExportState(today)
    setExportMessage(`Exported ${contents(data)}.`)
  }

  async function chooseFile(e: ChangeEvent<HTMLInputElement>) {
    setFile(undefined)
    setErrors([])
    setImportMessage('')
    const picked = e.target.files?.[0]
    if (!picked) return
    const result = parseBackup(await picked.text())
    if (result.ok) setFile({ name: picked.name, backup: result.backup })
    else setErrors(result.errors)
  }

  async function importNow() {
    if (!file) return
    const warning =
      mode === 'replace'
        ? `Replace ALL data on this device with ${file.name}? Anything not in the file will be deleted.`
        : `Merge ${file.name} into the data on this device?`
    if (!window.confirm(warning)) return
    const s = await repo.importBackup(file.backup, mode)
    setImportMessage(
      `Imported: ${s.added} added, ${s.updated} updated, ${s.unchanged} already up to date.`,
    )
    setFile(undefined)
  }

  return (
    <>
      <button
        type="button"
        className="link"
        onClick={() => navigate({ name: 'home' })}
      >
        ← Home
      </button>
      <h1>Settings</h1>

      <section aria-labelledby="export-heading">
        <h2 id="export-heading">Back up</h2>
        <p>
          Your data lives only in this browser. Export a backup file now and
          then, and keep it somewhere safe (iCloud Drive, email to yourself).
        </p>
        <p>
          Last export:{' '}
          {lastExport
            ? `${formatDate(lastExport)} (${daysSince === 0 ? 'today' : plural(daysSince!, 'day') + ' ago'})`
            : 'never'}
        </p>
        {remind && (
          <p className="notice" role="status">
            {lastExport
              ? `It's been over ${REMIND_AFTER_DAYS} days. A fresh backup would be a good idea.`
              : 'No backup yet. Export one so your fights are safe.'}
          </p>
        )}
        <button type="button" className="wide" onClick={exportNow}>
          Export backup
        </button>
        {exportMessage && <p role="status">{exportMessage}</p>}
      </section>

      <section aria-labelledby="import-heading">
        <h2 id="import-heading">Restore</h2>
        <Field label="Backup file">
          {({ id }) => (
            <input
              id={id}
              type="file"
              accept=".json,application/json"
              onChange={chooseFile}
            />
          )}
        </Field>

        {errors.length > 0 && (
          <div role="alert" className="error">
            <p>This file can't be imported:</p>
            <ul>
              {errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          </div>
        )}

        {file && (
          <>
            <p>
              {file.name}: {contents(file.backup)}, exported{' '}
              {formatDate(file.backup.exportedAt.slice(0, 10))}.
            </p>
            <fieldset className="choice-list">
              <legend>How to import</legend>
              <label>
                <input
                  type="radio"
                  name="import-mode"
                  checked={mode === 'merge'}
                  onChange={() => setMode('merge')}
                />{' '}
                Merge: add new records, keep whichever edit is newer
              </label>
              <label>
                <input
                  type="radio"
                  name="import-mode"
                  checked={mode === 'replace'}
                  onChange={() => setMode('replace')}
                />{' '}
                Replace: make this device match the file exactly
              </label>
            </fieldset>
            <button type="button" className="wide" onClick={importNow}>
              Import
            </button>
          </>
        )}
        {importMessage && <p role="status">{importMessage}</p>}
      </section>
    </>
  )
}
