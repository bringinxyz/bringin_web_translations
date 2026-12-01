import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { validateProject } from '../src/validate.ts'
import { ENGLISH, german, makeProject } from './helpers.ts'

function errorsFor(files: Record<string, unknown>): string[] {
  return validateProject(makeProject(files)).errors.map((e) =>
    e.key === undefined ? `${e.path}: ${e.message}` : `${e.path} ${e.key}: ${e.message}`,
  )
}

function assertOneError(files: Record<string, unknown>, pattern: RegExp): void {
  const errors = errorsFor(files)
  assert.equal(errors.length, 1, `expected one error, got:\n${errors.join('\n')}`)
  assert.match(errors[0] ?? '', pattern)
}

describe('a correct project', () => {
  it('passes with a full German translation', () => {
    const result = validateProject(
      makeProject({
        'en.arb': ENGLISH,
        'de.arb': german({
          common_action_save: 'Speichern',
          send_amount_label: 'Sie senden {amount}',
          home_items_count:
            '{count, plural, =1{1 Eintrag muss geprüft werden.} other{{count} Einträge müssen geprüft werden.}}',
          card_status_label: '{status, select, active{Aktiv} frozen{Gesperrt} other{Unbekannt}}',
          kyc_terms_message: 'Ich akzeptiere die <link>Bedingungen</link>.',
        }),
      }),
    )
    assert.deepEqual(result.errors, [])
    assert.deepEqual(result.completeness, [{ locale: 'de', translated: 5, total: 5, missing: [] }])
  })

  it('accepts a partial translation and reports what is missing', () => {
    const result = validateProject(
      makeProject({ 'en.arb': ENGLISH, 'de.arb': german({ common_action_save: 'Speichern' }) }),
    )
    assert.deepEqual(result.errors, [])
    assert.equal(result.completeness[0]?.translated, 1)
    assert.ok(result.completeness[0]?.missing.includes('send_amount_label'))
  })

  it('accepts # instead of {count} inside a plural, and extra plural categories', () => {
    assert.deepEqual(
      errorsFor({
        'en.arb': ENGLISH,
        'pl.arb': {
          '@@locale': 'pl',
          home_items_count:
            '{count, plural, one{# element} few{# elementy} many{# elementów} other{# elementu}}',
        },
      }),
      [],
    )
  })

  it('lets the placeholder move anywhere in the sentence', () => {
    assert.deepEqual(
      errorsFor({
        'en.arb': ENGLISH,
        'de.arb': german({ send_amount_label: '{amount} senden Sie' }),
      }),
      [],
    )
  })

  it('allows @key metadata copied into a translation', () => {
    assert.deepEqual(
      errorsFor({
        'en.arb': ENGLISH,
        'de.arb': german({
          send_amount_label: 'Sie senden {amount}',
          '@send_amount_label': ENGLISH['@send_amount_label'],
        }),
      }),
      [],
    )
  })
})

describe('file-level problems', () => {
  it('reports invalid JSON', () => {
    assertOneError({ 'en.arb': ENGLISH, 'de.arb': '{ "@@locale": "de", }' }, /not valid JSON/)
  })

  it('reports a missing English file', () => {
    assertOneError({ 'de.arb': german({}) }, /English source file is missing/)
  })

  it('reports a wrong @@locale', () => {
    assertOneError(
      { 'en.arb': ENGLISH, 'de.arb': { '@@locale': 'en', common_action_save: 'Speichern' } },
      /"@@locale": "de"/,
    )
  })

  it('reports a country variant in the file name', () => {
    const errors = errorsFor({ 'en.arb': ENGLISH, 'de-DE.arb': { '@@locale': 'de-DE' } })
    assert.ok(
      errors.some((e) => /two- or three-letter language code/.test(e)),
      errors.join('\n'),
    )
  })

  it('reports a value that is not text', () => {
    assertOneError(
      { 'en.arb': ENGLISH, 'de.arb': german({ common_action_save: 42 }) },
      /must be text/,
    )
  })
})

describe('translation problems', () => {
  it('reports a key English does not have', () => {
    assertOneError(
      { 'en.arb': ENGLISH, 'de.arb': german({ common_action_sav: 'Speichern' }) },
      /common_action_sav: not in messages\/en.arb/,
    )
  })

  it('reports an empty string', () => {
    assertOneError(
      { 'en.arb': ENGLISH, 'de.arb': german({ common_action_save: '  ' }) },
      /is empty/,
    )
  })

  it('reports a translated placeholder name', () => {
    const errors = errorsFor({
      'en.arb': ENGLISH,
      'de.arb': german({ send_amount_label: 'Sie senden {betrag}' }),
    })
    assert.equal(errors.length, 2, errors.join('\n'))
    assert.ok(errors.some((e) => /\{amount\} is missing/.test(e)))
    assert.ok(errors.some((e) => /\{betrag\} is not in English/.test(e)))
  })

  it('reports a dropped placeholder', () => {
    assertOneError(
      { 'en.arb': ENGLISH, 'de.arb': german({ send_amount_label: 'Sie senden' }) },
      /\{amount\} is missing/,
    )
  })

  it('reports a plural turned into plain text', () => {
    assertOneError(
      { 'en.arb': ENGLISH, 'de.arb': german({ home_items_count: '{count} Einträge' }) },
      /is a plural in English but a value here/,
    )
  })

  it('reports a dropped tag', () => {
    assertOneError(
      {
        'en.arb': ENGLISH,
        'de.arb': german({ kyc_terms_message: 'Ich akzeptiere die Bedingungen.' }),
      },
      /<link> is missing/,
    )
  })

  it('reports a translated select branch name', () => {
    assertOneError(
      {
        'en.arb': ENGLISH,
        'de.arb': german({
          card_status_label: '{status, select, aktiv{Aktiv} frozen{Gesperrt} other{Unbekannt}}',
        }),
      },
      /branch "aktiv" that English does not have/,
    )
  })

  it('reports a plural without other', () => {
    assertOneError(
      {
        'en.arb': ENGLISH,
        'de.arb': german({ home_items_count: '{count, plural, one{# Eintrag}}' }),
      },
      /needs an other\{…\} branch/,
    )
  })

  it('reports an invented plural category', () => {
    assertOneError(
      {
        'en.arb': ENGLISH,
        'de.arb': german({
          home_items_count: '{count, plural, eins{# Eintrag} other{# Einträge}}',
        }),
      },
      /"eins" is not a plural category/,
    )
  })

  it('reports unbalanced braces', () => {
    assertOneError(
      { 'en.arb': ENGLISH, 'de.arb': german({ send_amount_label: 'Sie senden {amount' }) },
      /broken message syntax|not closed/,
    )
  })

  it('reports a typed backslash-n', () => {
    assertOneError(
      { 'en.arb': ENGLISH, 'de.arb': german({ common_action_save: 'Zeile eins\\nZeile zwei' }) },
      /typed backslash-n/,
    )
  })

  it('points the error at the right line', () => {
    const root = makeProject({
      'en.arb': ENGLISH,
      'de.arb':
        '{\n  "@@locale": "de",\n  "common_action_save": "Speichern",\n  "nope_key": "x"\n}\n',
    })
    const [error] = validateProject(root).errors
    assert.equal(error?.line, 4)
  })
})

describe('English source rules', () => {
  it('requires a description for every placeholder', () => {
    assertOneError(
      { 'en.arb': { '@@locale': 'en', send_fee_label: 'Fee: {fee}' } },
      /\{fee\} needs a description/,
    )
  })

  it('reports a described placeholder the message does not use', () => {
    assertOneError(
      {
        'en.arb': {
          '@@locale': 'en',
          send_fee_label: 'Fee',
          '@send_fee_label': { placeholders: { fee: { type: 'String' } } },
        },
      },
      /describes \{fee\}, which the message does not use/,
    )
  })

  it('reports metadata for a key that does not exist', () => {
    assertOneError(
      { 'en.arb': { '@@locale': 'en', common_action_save: 'Save', '@common_action_sav': {} } },
      /describes a key that does not exist/,
    )
  })

  it('reports a key that is not snake_case', () => {
    assertOneError({ 'en.arb': { '@@locale': 'en', saveButton: 'Save' } }, /lower snake_case/)
  })
})
