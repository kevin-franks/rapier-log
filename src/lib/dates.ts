/** Local calendar date as YYYY-MM-DD (not UTC, so late-evening practices land on the right day). */
export function toLocalIsoDate(d: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** "Sat, Jan 16, 2027" for a YYYY-MM-DD string, without time-zone shifts. */
export function formatDate(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

const shortDate = (iso: string, withYear: boolean) => {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    ...(withYear ? { year: 'numeric' } : {}),
  })
}

/** "Fri, Jan 8 – Sat, Jan 9, 2027", or a single date for one-day events. */
export function formatDateRange(start: string, end: string): string {
  if (start === end) return shortDate(start, true)
  const sameYear = start.slice(0, 4) === end.slice(0, 4)
  return `${shortDate(start, !sameYear)} – ${shortDate(end, true)}`
}
