import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

// Two parts of the app once shared a class name ("count"), and the calendar's badge colours made the
// numbers on Today black. A class may have one home in the stylesheet: its rules sit within a few lines.
test('no class name has two homes in the stylesheet', () => {
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, c => c.replace(/[^\n]/g, ' '))
  const homes = new Map<string, number[]>()
  let depth = 0, media = 0
  css.split('\n').forEach((line, i) => {
    let sel = ''
    for (const ch of line) {
      if (ch === '{') { const s = sel.trim(); if (s.startsWith('@')) media = media || depth + 1; else if (!media && /^\.[\w-]+$/.test(s)) homes.set(s, [...homes.get(s) ?? [], i + 1]); depth++; sel = '' }
      else if (ch === '}') { depth--; if (media && depth < media) media = 0; sel = '' }
      else if (ch === ';') sel = ''
      else sel += ch
    }
  })
  const far = [...homes].filter(([, at]) => Math.max(...at) - Math.min(...at) > 8).map(([s, at]) => `${s} on lines ${at.join(', ')}`)
  assert.deepEqual(far, [])
})
