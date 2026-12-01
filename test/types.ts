// Compile-time checks of dist/*.d.ts, run by `npm run typecheck`. Nothing
// executes this file; it fails to compile if the published types regress.

import english from '../dist/en.js'
import pseudo from '../dist/en-XA.js'
import {
  type Locale,
  type MessageKey,
  type Messages,
  isLocale,
  loadMessages,
  locales,
} from '../dist/index.js'

// Keys are checked: a typo does not compile.
const key: MessageKey = 'common_action_save'
// @ts-expect-error — not a key
const typo: MessageKey = 'common_action_sav'

// English keeps its literal text, which next-intl uses to type placeholders.
const literal: Messages['common_action_save'] = 'Save'
// @ts-expect-error — the literal type is exactly the English text
const wrongLiteral: Messages['common_action_save'] = 'Speichern'

// Every locale is a known language code.
const first: Locale | undefined = locales[0]
// @ts-expect-error — the pseudo-locale is not a user-facing language
const notALanguage: Locale = 'en-XA'

const maybe: unknown = 'en'
const narrowed: Locale | null = isLocale(maybe) ? maybe : null

async function loaded(): Promise<string> {
  const messages = await loadMessages('en')
  return messages[key]
}

export const used = [
  english,
  pseudo,
  typo,
  literal,
  wrongLiteral,
  first,
  notALanguage,
  narrowed,
  loaded,
]
