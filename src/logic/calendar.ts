// Parses the "Atlantia Calendar" note from the Obsidian vault (SPEC 4.5).
// The note's table has no years in its dates ("10-13 — 10-18"), so years are
// inferred: they start at the first year named in the note's intro text
// (e.g. "Oct 2026 – Nov 2027") and roll over when the months wrap around.

export interface SCAEvent {
  start: string // YYYY-MM-DD
  end: string
  name: string
  location: string
  royals: string // e.g. "Q K"; empty when none listed
}

/** Splits a markdown table row on unescaped pipes, unescaping "\|" inside cells. */
export function splitRow(line: string): string[] {
  const cells: string[] = []
  let cell = ''
  const body = line.trim().replace(/^\|/, '').replace(/\|$/, '')
  for (let i = 0; i < body.length; i++) {
    if (body[i] === '\\' && body[i + 1] === '|') {
      cell += '|'
      i++
    } else if (body[i] === '|') {
      cells.push(cell.trim())
      cell = ''
    } else {
      cell += body[i]
    }
  }
  cells.push(cell.trim())
  return cells
}

/** "[[Target|Shown]]" -> "Shown", "[[Target]]" -> "Target"; other text unchanged. */
export function stripWikilinks(text: string): string {
  return text.replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, target, shown) =>
    (shown ?? target).trim(),
  )
}

const DATE_KEY = /^(\d{2})-(\d{2})\s*[—–-]\s*(\d{2})-(\d{2})$/
const EMPTY = new Set(['', '—', '–', '-'])

export class CalendarParseError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'CalendarParseError'
  }
}

/** First 4-digit year in the text before the table, e.g. from "Oct 2026 – Nov 2027". */
export function findStartYear(markdown: string): number | undefined {
  const beforeTable = markdown.split(/^\|/m)[0]
  const match = beforeTable.match(/\b(20\d{2})\b/)
  return match ? Number(match[1]) : undefined
}

/**
 * Parses event rows (Key | Event | Location | Details) into dated events,
 * in calendar order. Rows that aren't event rows (header, divider) are skipped.
 */
export function parseCalendar(
  markdown: string,
  startYear = findStartYear(markdown),
): SCAEvent[] {
  if (startYear === undefined) {
    throw new CalendarParseError(
      'No year found before the table; pass a start year.',
    )
  }
  const events: SCAEvent[] = []
  let year = startYear
  let lastMonth = 0

  for (const line of markdown.split('\n')) {
    if (!line.trim().startsWith('|')) continue
    const [key, rawName, location = '', details = ''] = splitRow(line)
    const m = key?.match(DATE_KEY)
    if (!m) continue // header or divider row

    const [startMonth, startDay, endMonth, endDay] = m.slice(1).map(Number)
    if (startMonth < lastMonth) year++ // e.g. December -> January
    lastMonth = startMonth
    const endYear = endMonth < startMonth ? year + 1 : year
    const pad = (n: number) => String(n).padStart(2, '0')

    events.push({
      start: `${year}-${pad(startMonth)}-${pad(startDay)}`,
      end: `${endYear}-${pad(endMonth)}-${pad(endDay)}`,
      name: stripWikilinks(rawName ?? '').trim(),
      location: EMPTY.has(location) ? '' : location,
      royals: EMPTY.has(details) ? '' : details,
    })
  }
  return events
}

/** Events that haven't ended before `today`, soonest first. */
export function upcomingEvents(
  events: readonly SCAEvent[],
  today: string,
): SCAEvent[] {
  return events
    .filter((e) => e.end >= today)
    .sort(
      (a, b) => a.start.localeCompare(b.start) || a.name.localeCompare(b.name),
    )
}

const ROYAL_TITLES: Record<string, string> = {
  K: 'King',
  Q: 'Queen',
  Pr: 'Prince',
  P: 'Princess',
}

/** "Q K Pr P" -> "Queen, King, Prince, Princess"; unknown codes are kept as-is. */
export function royalsLabel(royals: string): string {
  return royals
    .split(/\s+/)
    .filter(Boolean)
    .map((code) => ROYAL_TITLES[code] ?? code)
    .join(', ')
}
