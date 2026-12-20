import { createContext, use } from 'react'
import type { Repository } from '../data/repository'

// Context lets any screen reach the repository without passing it through
// every component. Tests provide a repository backed by an in-memory DB.
export const RepoContext = createContext<Repository | null>(null)

export function useRepo(): Repository {
  // React 19's `use` reads context like useContext, but can also be called conditionally.
  const repo = use(RepoContext)
  if (!repo) throw new Error('useRepo must be used inside <RepoContext>')
  return repo
}
