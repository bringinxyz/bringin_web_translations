// ICU MessageFormat helpers. Messages are parsed with the same parser family
// next-intl uses at runtime, so a message that passes here also renders there.

import { type MessageFormatElement, TYPE, parse } from '@formatjs/icu-messageformat-parser'

/**
 * How a placeholder is used. `plural`/`select` win over a plain `{count}` used
 * inside their own branches, so `{count, plural, other{{count} items}}` and
 * `{count, plural, other{# items}}` have the same signature.
 */
export type ArgumentKind = 'value' | 'plural' | 'selectordinal' | 'select' | 'tag'

export interface MessageShape {
  /** Placeholder name → how it is used. */
  readonly args: ReadonlyMap<string, ArgumentKind>
  /** For each `select`, the option keys it lists (`male`, `other`, …). */
  readonly selectOptions: ReadonlyMap<string, ReadonlySet<string>>
  /** Plural branch keys that are not a valid CLDR category or `=N`. */
  readonly invalidPluralKeys: readonly string[]
}

const PLURAL_CATEGORIES = new Set(['zero', 'one', 'two', 'few', 'many', 'other'])
const EXACT_PLURAL = /^=\d+$/
const STRONG: ReadonlySet<ArgumentKind> = new Set(['plural', 'selectordinal', 'select', 'tag'])

export type ParseResult =
  | { readonly ok: true; readonly ast: MessageFormatElement[] }
  | { readonly ok: false; readonly error: string }

export function parseMessage(message: string): ParseResult {
  try {
    return { ok: true, ast: parse(message, { requiresOtherClause: true }) }
  } catch (error) {
    return { ok: false, error: describeParseError(error) }
  }
}

function describeParseError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error)
  const hints: Record<string, string> = {
    MISSING_OTHER_CLAUSE: 'every plural or select needs an other{…} branch',
    EXPECT_ARGUMENT_CLOSING_BRACE: 'a { is not closed with }',
    UNMATCHED_CLOSING_TAG: 'a closing </tag> does not match its opening <tag>',
    UNCLOSED_TAG: 'a <tag> is never closed',
    EMPTY_ARGUMENT: 'there is an empty {} — write the placeholder name inside',
    MALFORMED_ARGUMENT: 'a placeholder name contains characters that are not allowed',
  }
  const hint = hints[message]
  return hint === undefined ? `broken message syntax (${message})` : `${hint} (${message})`
}

export function messageShape(ast: readonly MessageFormatElement[]): MessageShape {
  const args = new Map<string, ArgumentKind>()
  const selectOptions = new Map<string, Set<string>>()
  const invalidPluralKeys: string[] = []

  const note = (name: string, kind: ArgumentKind): void => {
    const current = args.get(name)
    if (current === undefined || (!STRONG.has(current) && STRONG.has(kind))) args.set(name, kind)
  }

  const walk = (elements: readonly MessageFormatElement[]): void => {
    for (const element of elements) {
      switch (element.type) {
        case TYPE.argument:
        case TYPE.number:
        case TYPE.date:
        case TYPE.time:
          note(element.value, 'value')
          break
        case TYPE.tag:
          note(element.value, 'tag')
          walk(element.children)
          break
        case TYPE.select: {
          note(element.value, 'select')
          const keys = selectOptions.get(element.value) ?? new Set<string>()
          for (const [key, option] of Object.entries(element.options)) {
            keys.add(key)
            walk(option.value)
          }
          selectOptions.set(element.value, keys)
          break
        }
        case TYPE.plural:
          note(element.value, element.pluralType === 'ordinal' ? 'selectordinal' : 'plural')
          for (const [key, option] of Object.entries(element.options)) {
            if (!PLURAL_CATEGORIES.has(key) && !EXACT_PLURAL.test(key)) invalidPluralKeys.push(key)
            walk(option.value)
          }
          break
        case TYPE.literal:
        case TYPE.pound:
          break
      }
    }
  }

  walk(ast)
  return { args, selectOptions, invalidPluralKeys }
}

/** Placeholders the app must pass a value for (tags are passed as render functions). */
export function valueArguments(shape: MessageShape): string[] {
  return [...shape.args].filter(([, kind]) => kind !== 'tag').map(([name]) => name)
}
