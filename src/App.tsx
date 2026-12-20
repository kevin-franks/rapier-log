import { useState } from 'react'
import type { Repository } from './data/repository'
import { toLocalIsoDate } from './lib/dates'
import { HomeScreen } from './ui/HomeScreen'
import { MatchupForm, type MatchupPrefill } from './ui/MatchupForm'
import { MatchupScreen } from './ui/MatchupScreen'
import { RepoContext } from './ui/RepoContext'
import { SessionScreen } from './ui/SessionScreen'

// Screens are switched with plain state rather than a router library:
// v1 has four screens and no need for shareable URLs.
export type View =
  | { name: 'home' }
  | { name: 'session'; sessionId: string }
  | { name: 'new-matchup'; sessionId: string; prefill?: MatchupPrefill }
  | { name: 'matchup'; matchupId: string }

interface AppProps {
  repo: Repository
  /** Today's date as YYYY-MM-DD; injectable for tests. */
  today?: () => string
}

function App({ repo, today = () => toLocalIsoDate() }: AppProps) {
  const [view, setView] = useState<View>({ name: 'home' })
  // Bumping the key remounts a screen so it reloads fresh data.
  const key = JSON.stringify(view)

  return (
    <RepoContext value={repo}>
      <main className="app">
        {view.name === 'home' && (
          <HomeScreen key={key} today={today()} navigate={setView} />
        )}
        {view.name === 'session' && (
          <SessionScreen
            key={key}
            sessionId={view.sessionId}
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
