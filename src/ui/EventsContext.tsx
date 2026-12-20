import { createContext, use } from 'react'
import type { SCAEvent } from '../logic/calendar'

// The kingdom calendar (from `npm run events`), available to any screen.
// Tests provide their own list.
export const EventsContext = createContext<readonly SCAEvent[]>([])

export const useEvents = () => use(EventsContext)
