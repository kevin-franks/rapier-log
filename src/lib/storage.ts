// Small device-local settings kept in localStorage (not IndexedDB): they are
// about this browser, not part of the fight data, so they aren't in backups.

const LAST_EXPORT_KEY = 'sca-tracker:last-export'

/** Date of the last export as YYYY-MM-DD, if any. */
export function getLastExport(): string | undefined {
  return localStorage.getItem(LAST_EXPORT_KEY) ?? undefined
}

export function setLastExport(date: string): void {
  localStorage.setItem(LAST_EXPORT_KEY, date)
}

/** Starts a browser download of a text file. */
export function downloadTextFile(
  fileName: string,
  text: string,
  type = 'application/json',
) {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  a.click()
  // Give the browser a moment to start the download before freeing the blob.
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
