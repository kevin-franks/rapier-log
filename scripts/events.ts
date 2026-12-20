// Reads the Atlantia calendar note from the Obsidian vault and writes the
// events the app shows (SPEC 4.5). Read-only on the vault.
//
//   npm run events                       # default vault path
//   npm run events -- path/to/note.md    # another file
//   npm run events -- path/to/note.md 2027   # force the start year
//
// Node 24 runs this TypeScript file directly (type stripping), so no build step.
import { readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { parseCalendar } from '../src/logic/calendar.ts'

const DEFAULT_NOTE = join(
  homedir(),
  'Documents/obsidian/SCA/Atlantia Calendar.md',
)
const OUT = new URL('../src/data/events.json', import.meta.url)

const [notePath = DEFAULT_NOTE, yearArg] = process.argv.slice(2)
const startYear = yearArg ? Number(yearArg) : undefined

const markdown = readFileSync(notePath, 'utf8')
const events = parseCalendar(markdown, startYear)
if (events.length === 0) {
  console.error(`No event rows found in ${notePath}`)
  process.exit(1)
}

writeFileSync(OUT, JSON.stringify(events, null, 2) + '\n')
console.log(
  `Wrote ${events.length} events (${events[0].start} to ${events[events.length - 1].end}) to src/data/events.json`,
)
