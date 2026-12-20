import { useState } from 'react'
import type { Repository } from './data/repository'
import { toLocalIsoDate } from './lib/dates'
import type { HistoryFilter } from './logic/history'
import { thisYear, type StatsFilter } from './logic/stats'
import { HistoryScreen } from './ui/HistoryScreen'
import { HomeScreen } from './ui/HomeScreen'
import { MatchupForm, type MatchupPrefill } from './ui/MatchupForm'
import { MatchupScreen } from './ui/MatchupScreen'
import { RepoContext } from './ui/RepoContext'
import { SessionScreen } from './ui/SessionScreen'
import { StatsScreen } from './ui/StatsScreen'

// Screens are switched with plain state rather than a router library:
// v1 has a handful of screens and no need for shareable URLs.
export type View =
  | { name: 'home' }
  | { name: 'history' }
  | { name: 'stats' }
  | { name: 'session'; sessionId: string; from?: 'history' }
  | { name: 'new-matchup'; sessionId: string; prefill?: MatchupPrefill }
  | { name: 'matchup'; matchupId: string }

interface AppProps {
  repo: Repository
  /** Today's date as YYYY-MM-DD; injectable for tests. */
  today?: () => string
}

function App({ repo, today = () => toLocalIsoDate() }: AppProps) {
  const [view, setView] = useState<View>({ name: 'home' })
  // Kept here, not in the history screen, so filters survive opening a session and coming back.
  const [historyFilter, setHistoryFilter] = useState<HistoryFilter>({})
  const [statsFilter, setStatsFilter] = useState<StatsFilter>(() =>
    thisYear(today()),
  )
  // Bumping the key remounts a screen so it reloads fresh data.
  const key = JSON.stringify(view)

  return (
    <RepoContext value={repo}>
      <main className="app">
        {view.name === 'home' && (
          <HomeScreen key={key} today={today()} navigate={setView} />
        )}
        {view.name === 'history' && (
          <HistoryScreen
            filter={historyFilter}
            onFilterChange={setHistoryFilter}
            navigate={setView}
          />
        )}
        {view.name === 'stats' && (
          <StatsScreen
            today={today()}
            filter={statsFilter}
            onFilterChange={setStatsFilter}
            navigate={setView}
          />
        )}
        {view.name === 'session' && (
          <SessionScreen
            key={key}
            sessionId={view.sessionId}
            from={view.from}
            navigate={setView}
          />
        )}
        {view.name === 'new-matchup' && (
          <MatchupForm
            key={key}
            sessionId={view.sessionId}
            prefill={view.prefill}
            navigate={setView}
          />
        )}
        {view.name === 'matchup' && (
          <MatchupScreen
            key={key}
            matchupId={view.matchupId}
            navigate={setView}
          />
        )}
      </main>
    </RepoContext>
  )
}

export default App
