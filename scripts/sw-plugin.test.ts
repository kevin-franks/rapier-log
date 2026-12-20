import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { precacheList, renderServiceWorker, versionOf } from './sw-plugin.ts'

describe('precacheList', () => {
  it('lists the app shell first, then built files sorted, without maps or the worker', () => {
    expect(
      precacheList([
        'index.html',
        'assets/index-abc.js',
        'assets/index-abc.js.map',
        'sw.js',
        'icons/icon-192.png',
        '.DS_Store',
        'assets/index-abc.js',
      ]),
    ).toEqual(['./', 'assets/index-abc.js', 'icons/icon-192.png', 'index.html'])
  })
})

describe('versionOf', () => {
  const files = new Map([
    ['index.html', '<html>'],
    ['assets/a.js', 'one'],
  ])

  it('is stable regardless of order', () => {
    const reversed = new Map([...files].reverse())
    expect(versionOf(reversed)).toBe(versionOf(files))
    expect(versionOf(files)).toMatch(/^[0-9a-f]{12}$/)
  })

  it('changes when any file content changes', () => {
    expect(versionOf(new Map([...files, ['assets/a.js', 'two']]))).not.toBe(
      versionOf(files),
    )
  })
})

describe('renderServiceWorker', () => {
  it('fills both placeholders in the real worker source', () => {
    const source = readFileSync('sw/sw.js', 'utf8')
    const out = renderServiceWorker(source, ['./', 'index.html'], 'abc123')
    expect(out).toContain('const VERSION = "abc123"')
    expect(out).toContain('["./","index.html"]')
    expect(out).not.toMatch(/__SW_/)
  })

  it('fails loudly if the placeholders are gone', () => {
    expect(() => renderServiceWorker('nothing here', [], 'x')).toThrow(
      /placeholders/,
    )
  })
})
