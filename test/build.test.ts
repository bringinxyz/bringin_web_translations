import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import { pathToFileURL } from 'node:url'

import { buildDist } from '../src/build.ts'
import { staleDistFiles, writeDist } from '../src/dist.ts'
import { type MessageFormatElement, TYPE } from '@formatjs/icu-messageformat-parser'

import { messageShape, parseMessage } from '../src/icu.ts'
import { pseudoLocalize } from '../src/pseudo.ts'
import { validateProject } from '../src/validate.ts'
import { ENGLISH, german, makeProject } from './helpers.ts'

interface BuiltIndex {
  defaultLocale: string
  locales: readonly string[]
  pseudoLocale: string
  isLocale(value: unknown): boolean
  loadMessages(locale: string): Promise<Record<string, string>>
}

async function buildAndImport(
  files: Record<string, unknown>,
): Promise<{ root: string; index: BuiltIndex }> {
  const root = makeProject(files)
  writeDist(root, buildDist(validateProject(root)))
  const index = (await import(pathToFileURL(join(root, 'dist', 'index.js')).href)) as BuiltIndex
  return { root, index }
}

describe('the built package', () => {
  it('lists English first, then the translations', async () => {
    const { index } = await buildAndImport({
      'en.arb': ENGLISH,
      'fr.arb': { '@@locale': 'fr', common_action_save: 'Enregistrer' },
      'de.arb': german({ common_action_save: 'Speichern' }),
    })
    assert.equal(index.defaultLocale, 'en')
    assert.deepEqual(index.locales, ['en', 'de', 'fr'])
    assert.equal(index.pseudoLocale, 'en-XA')
  })

  it('fills missing German keys with English', async () => {
    const { index } = await buildAndImport({
      'en.arb': ENGLISH,
      'de.arb': german({ common_action_save: 'Speichern' }),
    })
    const messages = await index.loadMessages('de')
    assert.equal(messages['common_action_save'], 'Speichern')
    assert.equal(messages['send_amount_label'], 'You send {amount}')
    assert.equal(Object.keys(messages).length, 5)
  })

  it('serves the pseudo-locale but does not offer it as a language', async () => {
    const { index } = await buildAndImport({ 'en.arb': ENGLISH })
    const messages = await index.loadMessages('en-XA')
    assert.match(messages['common_action_save'] ?? '', /^\[Šåṽé ·+\]$/)
    assert.equal(index.isLocale('en-XA'), false)
  })

  it('rejects unknown locales, including object property names', async () => {
    const { index } = await buildAndImport({ 'en.arb': ENGLISH })
    assert.equal(index.isLocale('de'), false)
    assert.equal(index.isLocale('constructor'), false)
    await assert.rejects(index.loadMessages('constructor'), /Unknown locale/)
    await assert.rejects(index.loadMessages('de'), /Unknown locale/)
  })

  it('refuses to build while there are errors', () => {
    const root = makeProject({ 'en.arb': ENGLISH, 'de.arb': german({ nope_key: 'x' }) })
    assert.throws(() => buildDist(validateProject(root)), /cannot build/)
  })
})

describe('dist/ sync check', () => {
  it('finds changed, missing and leftover files', () => {
    const root = makeProject({
      'en.arb': ENGLISH,
      'de.arb': german({ common_action_save: 'Speichern' }),
    })
    const files = buildDist(validateProject(root))
    writeDist(root, files)
    assert.deepEqual(staleDistFiles(root, files), [])

    writeFileSync(join(root, 'dist', 'de.json'), '{}')
    writeFileSync(join(root, 'dist', 'fr.js'), 'export default {}')
    const withoutEnglishTypes = new Map(files)
    withoutEnglishTypes.set('extra.js', '')
    assert.deepEqual(staleDistFiles(root, withoutEnglishTypes), ['de.json', 'extra.js', 'fr.js'])
  })
})

/** All translatable text in a message — what the user reads, without placeholder or branch names. */
function literalText(elements: readonly MessageFormatElement[]): string {
  return elements
    .map((element) => {
      if (element.type === TYPE.literal) return element.value
      if (element.type === TYPE.tag) return literalText(element.children)
      if (element.type === TYPE.plural || element.type === TYPE.select) {
        return Object.values(element.options)
          .map((option) => literalText(option.value))
          .join(' ')
      }
      return ''
    })
    .join('')
}

describe('pseudo-localization', () => {
  const samples = [
    ...Object.entries(ENGLISH)
      .filter(([key]) => !key.startsWith('@'))
      .map(([, value]) => value as string),
    "Don't send to {name}'s old address",
    '{count, plural, =0{No items} one{# item} other{# items}}',
    'Use <b>{code}</b> within {minutes} minutes.',
  ]

  for (const message of samples) {
    it(`keeps the structure of: ${message}`, () => {
      const pseudo = pseudoLocalize(message)
      const original = parseMessage(message)
      const result = parseMessage(pseudo)
      assert.ok(original.ok && result.ok, `pseudo text does not parse: ${pseudo}`)
      assert.deepEqual(messageShape(result.ast).args, messageShape(original.ast).args)
      assert.match(pseudo, /^\[.*·\]$/s)
      assert.doesNotMatch(literalText(result.ast), /[A-Za-z]/, pseudo)
    })
  }
})
