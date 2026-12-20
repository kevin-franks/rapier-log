import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { Matchup, Opponent, Session } from './types'

// IndexedDB schema. `DBSchema` lets idb type-check store names, keys and
// index names, so a typo like db.get('sesions', id) is a compile error.
export interface TrackerSchema extends DBSchema {
  sessions: {
    key: string // Session.id
    value: Session
    indexes: { 'by-date': string }
  }
  matchups: {
    key: string // Matchup.id
    value: Matchup
    indexes: { 'by-session': string }
  }
  opponents: {
    key: string // Opponent.name
    value: Opponent
  }
}

export type TrackerDB = IDBPDatabase<TrackerSchema>

export const DB_NAME = 'sca-tracker'
/** Bump when stores or indexes change, and add a migration step in `upgrade`. */
export const DB_VERSION = 1

export function openTrackerDB(name: string = DB_NAME): Promise<TrackerDB> {
  return openDB<TrackerSchema>(name, DB_VERSION, {
    upgrade(db, oldVersion) {
      // Each block runs once, in order, for databases older than that version.
      if (oldVersion < 1) {
        const sessions = db.createObjectStore('sessions', { keyPath: 'id' })
        sessions.createIndex('by-date', 'date')
        const matchups = db.createObjectStore('matchups', { keyPath: 'id' })
        matchups.createIndex('by-session', 'sessionId')
        db.createObjectStore('opponents', { keyPath: 'name' })
      }
    },
  })
}
