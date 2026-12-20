// A small Vite plugin (no dependency) that turns sw/sw.js into dist/sw.js with
// the list of files to save for offline and a content-based version.
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import type { Plugin } from 'vite'

/** Files the app needs offline: everything built, minus source maps and the worker itself. */
export function precacheList(files: readonly string[]): string[] {
  const urls = files
    .map((f) => f.replaceAll('\\', '/'))
    .filter((f) => !f.endsWith('.map') && f !== 'sw.js' && !f.startsWith('.'))
  return ['./', ...[...new Set(urls)].sort()]
}

/** Short hash over every file's name and content, so any change makes a new version. */
export function versionOf(
  files: ReadonlyMap<string, string | Uint8Array>,
): string {
  const hash = createHash('sha256')
  for (const name of [...files.keys()].sort()) {
    hash.update(name)
    hash.update(files.get(name)!)
  }
  return hash.digest('hex').slice(0, 12)
}

/** Fills the placeholders in the worker source. */
export function renderServiceWorker(
  source: string,
  precache: readonly string[],
  version: string,
) {
  if (
    !source.includes("'__SW_VERSION__'") ||
    !source.includes('__SW_PRECACHE__')
  ) {
    throw new Error('sw/sw.js is missing its placeholders')
  }
  return source
    .replace("'__SW_VERSION__'", JSON.stringify(version))
    .replace('__SW_PRECACHE__', JSON.stringify(precache))
}

function listFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    return statSync(path).isDirectory()
      ? listFiles(path).map((f) => `${name}/${f}`)
      : [name]
  })
}

export function serviceWorker(source = 'sw/sw.js'): Plugin {
  let publicDir = ''
  return {
    name: 'sca-service-worker',
    apply: 'build', // dev server runs without a worker
    enforce: 'post', // after Vite emits index.html, so it's in the list
    configResolved(config) {
      publicDir = config.publicDir
    },
    generateBundle(_options, bundle) {
      const contents = new Map<string, string | Uint8Array>()
      for (const [name, output] of Object.entries(bundle)) {
        contents.set(
          name,
          output.type === 'chunk' ? output.code : output.source,
        )
      }
      for (const name of publicDir ? listFiles(publicDir) : []) {
        contents.set(name, readFileSync(join(publicDir, name)))
      }
      const precache = precacheList([...contents.keys()])
      if (!precache.includes('index.html')) {
        this.error(
          'index.html is not in the bundle yet; the worker would not work offline.',
        )
      }
      const workerSource = readFileSync(source, 'utf8')
      // The worker's own code counts too, so a fix to it gets a fresh cache.
      const version = versionOf(new Map([...contents, ['sw.js', workerSource]]))
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: renderServiceWorker(workerSource, precache, version),
      })
      this.info(
        `sw.js: ${precache.length} files, version ${version} (${relative('.', source)})`,
      )
    },
  }
}
