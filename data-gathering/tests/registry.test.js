import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { BAYBAYIN_CLASSES, getCollectionProgress } from '../src/protocol.js'

const { glyphs, words } = JSON.parse(readFileSync('assets/registry.json'))

test('Registry, original PNG checksums and curriculum sequences', () => {
  assert.equal(glyphs.length, 63)
  assert.deepEqual(
    glyphs.map((g) => g.id),
    BAYBAYIN_CLASSES,
  )
  assert.equal(new Set(glyphs.map((g) => g.sha256)).size, 63)
  assert.equal(glyphs.filter((g) => g.origin === 'gavino-png').length, 59)
  const bases = [
    'a',
    'e_i',
    'o_u',
    'k',
    'g',
    'ng',
    't',
    'd',
    'n',
    'p',
    'b',
    'm',
    'y',
    'r',
    'l',
    'w',
    's',
    'h',
  ]
  const modifiers = ['none', 'above', 'below', 'virama']
  for (const [i, base] of bases.entries()) {
    const ids =
      i < 3
        ? [base]
        : [base === 'd' ? 'da_ra' : base + 'a', base + 'e_' + base + 'i', base + 'o_' + base + 'u', base]
    ids.forEach((id, j) => {
      const g = glyphs.find((g) => g.id === id)
      assert.equal(g.classIndex, BAYBAYIN_CLASSES.indexOf(id))
      assert.equal(g.base, base)
      assert.equal(g.modifier, i < 3 ? 'not_applicable' : modifiers[j])
      assert.equal(g.unicode, String.fromCodePoint(0x1700 + i) + ['', 'ᜒ', 'ᜓ', '᜔'][j])
      if (base === 'r') assert.equal(g.origin, 'collector-a3aa3c8')
      else {
        const name =
          i < 3
            ? ['A', 'IE', 'OU'][i]
            : (base === 'd' ? 'DR' : base.toUpperCase()) + ['A', 'IE', 'OU', 'x'][j]
        assert.ok(g.file.endsWith(' - ' + name + '.png'))
      }
      const bytes = readFileSync('assets/guides/' + id + '.png')
      assert.equal(createHash('sha256').update(bytes).digest('hex'), g.sha256)
    })
  }
  assert.equal(words.length, 17)
  for (const w of words)
    assert.equal(w.tokens.map((id) => glyphs.find((g) => g.id === id).unicode).join(''), w.unicode)
  assert.deepEqual(words.find((w) => w.word === 'kaibigan').tokens, ['ka', 'e_i', 'be_bi', 'ga', 'n'])
})
test('Recovered protocol caps counts at five and keeps classes distinct', () => {
  const p = getCollectionProgress({ a: Array(7), r: Array(3), d: Array(2) })
  assert.equal(p.expectedAttemptCount, 315)
  assert.equal(p.completedAttemptCount, 10)
  assert.equal(p.completedCharacterCount, 1)
})
