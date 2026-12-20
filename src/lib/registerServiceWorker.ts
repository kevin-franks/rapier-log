// Offline support and storage protection, production builds only (SPEC 5).
export function registerServiceWorker() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch((error: unknown) => {
      console.warn('Offline support unavailable:', error)
    })
  })
  // Ask the browser not to clear our data when space runs low. Browsers decide;
  // installed (home-screen) apps are usually granted it.
  void navigator.storage?.persist?.()
}
