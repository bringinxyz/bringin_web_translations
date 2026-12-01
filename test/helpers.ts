import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

/** English used by most tests: a plain string, a placeholder, a plural, a select and a tag. */
export const ENGLISH = {
  '@@locale': 'en',
  common_action_save: 'Save',
  send_amount_label: 'You send {amount}',
  '@send_amount_label': { placeholders: { amount: { type: 'String', example: '€25,00' } } },
  home_items_count: '{count, plural, =1{1 item needs review.} other{{count} items need review.}}',
  '@home_items_count': { placeholders: { count: { type: 'num', example: '3' } } },
  card_status_label: '{status, select, active{Active} frozen{Frozen} other{Unknown}}',
  '@card_status_label': { placeholders: { status: { type: 'String', example: 'active' } } },
  kyc_terms_message: 'I accept the <link>terms</link>.',
} as const

/** A throwaway project folder with messages/<locale>.arb files. Values may be raw text. */
export function makeProject(files: Record<string, unknown>): string {
  const root = mkdtempSync(join(tmpdir(), 'bringin-web-translations-'))
  mkdirSync(join(root, 'messages'))
  for (const [name, contents] of Object.entries(files)) {
    const text = typeof contents === 'string' ? contents : JSON.stringify(contents, null, 2)
    writeFileSync(join(root, 'messages', name), text)
  }
  return root
}

export function german(overrides: Record<string, unknown>): Record<string, unknown> {
  return { '@@locale': 'de', ...overrides }
}
