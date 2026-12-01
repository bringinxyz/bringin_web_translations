// The checks every pull request must pass. They exist to stop the ways a
// translation breaks the web app: a key the app never asks for, a renamed or
// dropped {placeholder}, broken plural syntax, or a blank string.

import { type ArbFile, LOCALE_CODE, TEMPLATE_LOCALE, lineOf, listArbFiles, readArb } from './arb.ts'
import { type MessageShape, messageShape, parseMessage, valueArguments } from './icu.ts'

/** `<feature>_<subfeature>_<role>[_<detail>]`, lower snake_case. */
const KEY_NAME = /^[a-z][a-z0-9]*(_[a-z0-9]+)+$/

export interface Issue {
  readonly path: string
  readonly line?: number | undefined
  readonly key?: string | undefined
  readonly message: string
}

export interface LocaleCompleteness {
  readonly locale: string
  readonly translated: number
  readonly total: number
  readonly missing: readonly string[]
}

export interface ValidatedLocale {
  readonly locale: string
  /** Valid messages only, in English key order. */
  readonly messages: ReadonlyMap<string, string>
}

export interface ValidationResult {
  readonly errors: readonly Issue[]
  readonly template: ValidatedLocale | undefined
  /** Every locale except English, sorted by code. */
  readonly translations: readonly ValidatedLocale[]
  readonly completeness: readonly LocaleCompleteness[]
}

const issue = (file: ArbFile, key: string | undefined, message: string): Issue => ({
  path: file.path,
  line: key === undefined ? undefined : lineOf(file, key),
  key,
  message,
})

/** Shared checks for any .arb file: header, string values, ICU syntax, no `\n` typed as text. */
function checkFile(file: ArbFile, errors: Issue[]): Map<string, MessageShape> {
  if (!LOCALE_CODE.test(file.locale)) {
    errors.push(
      issue(
        file,
        undefined,
        `file name must be a two- or three-letter language code, like de.arb or fr.arb (got ${file.locale}.arb)`,
      ),
    )
  }
  if (file.declaredLocale !== file.locale) {
    errors.push(
      issue(
        file,
        '@@locale',
        `the first entry must be "@@locale": "${file.locale}" (found ${JSON.stringify(file.declaredLocale)})`,
      ),
    )
  }

  const shapes = new Map<string, MessageShape>()
  for (const [key, value] of file.messages) {
    if (typeof value !== 'string') {
      errors.push(issue(file, key, 'the value must be text in "quotes"'))
      continue
    }
    if (value.includes('\\n')) {
      errors.push(
        issue(
          file,
          key,
          'contains a typed backslash-n, which the app would show as the characters \\n. Use a single \\n in the file for a line break.',
        ),
      )
    }
    const parsed = parseMessage(value)
    if (!parsed.ok) {
      errors.push(issue(file, key, parsed.error))
      continue
    }
    const shape = messageShape(parsed.ast)
    for (const bad of shape.invalidPluralKeys) {
      errors.push(
        issue(
          file,
          key,
          `"${bad}" is not a plural category. Use =0 =1 =2 zero one two few many other.`,
        ),
      )
    }
    shapes.set(key, shape)
  }
  return shapes
}

function checkTemplate(file: ArbFile, shapes: Map<string, MessageShape>, errors: Issue[]): void {
  for (const key of file.messages.keys()) {
    if (!KEY_NAME.test(key)) {
      errors.push(
        issue(
          file,
          key,
          'key must be lower snake_case like feature_screen_title (see CONTRIBUTING.md)',
        ),
      )
    }
  }
  for (const [key, meta] of file.metadata) {
    if (!file.messages.has(key)) {
      errors.push(issue(file, `@${key}`, `"@${key}" describes a key that does not exist`))
      continue
    }
    if (meta === null || typeof meta !== 'object' || Array.isArray(meta)) {
      errors.push(issue(file, `@${key}`, `"@${key}" must be an object`))
    }
  }
  for (const [key, shape] of shapes) {
    const placeholders = placeholdersOf(file.metadata.get(key))
    for (const name of valueArguments(shape)) {
      if (!placeholders.has(name)) {
        errors.push(
          issue(
            file,
            key,
            `{${name}} needs a description in "@${key}": { "placeholders": { "${name}": { "type": "String", "example": "…" } } } so translators know what it is`,
          ),
        )
      }
    }
    for (const name of placeholders) {
      if (!shape.args.has(name)) {
        errors.push(
          issue(file, `@${key}`, `"@${key}" describes {${name}}, which the message does not use`),
        )
      }
    }
  }
}

function placeholdersOf(meta: unknown): Set<string> {
  if (meta === null || typeof meta !== 'object') return new Set()
  const placeholders = (meta as { placeholders?: unknown }).placeholders
  if (placeholders === null || typeof placeholders !== 'object') return new Set()
  return new Set(Object.keys(placeholders))
}

function checkTranslation(
  file: ArbFile,
  shapes: Map<string, MessageShape>,
  template: ArbFile,
  templateShapes: Map<string, MessageShape>,
  errors: Issue[],
): void {
  for (const [key, value] of file.messages) {
    if (!template.messages.has(key)) {
      errors.push(
        issue(
          file,
          key,
          `not in ${template.path} — a typo, or the English key was renamed or removed. Delete it or fix the name.`,
        ),
      )
      continue
    }
    if (typeof value === 'string' && value.trim() === '') {
      errors.push(
        issue(
          file,
          key,
          'is empty. Delete the line instead — the app then shows the English text.',
        ),
      )
      continue
    }
    const shape = shapes.get(key)
    const english = templateShapes.get(key)
    if (shape === undefined || english === undefined) continue // syntax error already reported
    errors.push(...compareShapes(file, key, english, shape))
  }
  for (const key of file.metadata.keys()) {
    if (!template.messages.has(key)) {
      errors.push(
        issue(file, `@${key}`, `"@${key}" describes a key that is not in ${template.path}`),
      )
    }
  }
}

function compareShapes(
  file: ArbFile,
  key: string,
  english: MessageShape,
  shape: MessageShape,
): Issue[] {
  const found: Issue[] = []
  const show = (name: string, kind: string): string => (kind === 'tag' ? `<${name}>` : `{${name}}`)
  for (const [name, kind] of english.args) {
    const theirs = shape.args.get(name)
    if (theirs === undefined) {
      found.push(
        issue(
          file,
          key,
          `${show(name, kind)} is missing. Copy it exactly from English; only translate the words around it.`,
        ),
      )
    } else if (theirs !== kind) {
      found.push(
        issue(
          file,
          key,
          `{${name}} is a ${kind} in English but a ${theirs} here. Keep the same structure as English.`,
        ),
      )
    }
  }
  for (const [name, kind] of shape.args) {
    if (!english.args.has(name)) {
      found.push(
        issue(
          file,
          key,
          `${show(name, kind)} is not in English. Placeholder names must not be translated (e.g. keep {amount}, not {betrag}).`,
        ),
      )
    }
  }
  for (const [name, options] of shape.selectOptions) {
    const allowed = english.selectOptions.get(name)
    if (allowed === undefined) continue
    for (const option of options) {
      if (!allowed.has(option)) {
        found.push(
          issue(
            file,
            key,
            `{${name}, select, …} has a branch "${option}" that English does not have. Keep the English branch names.`,
          ),
        )
      }
    }
  }
  return found
}

export function validateProject(root: string): ValidationResult {
  const errors: Issue[] = []
  const files: ArbFile[] = []
  for (const name of listArbFiles(root)) {
    const read = readArb(root, name)
    if ('messages' in read) files.push(read)
    else errors.push({ path: read.path, message: read.message })
  }

  const template = files.find((f) => f.locale === TEMPLATE_LOCALE)
  if (template === undefined) {
    if (!errors.some((e) => e.path === `messages/${TEMPLATE_LOCALE}.arb`)) {
      errors.push({
        path: `messages/${TEMPLATE_LOCALE}.arb`,
        message: 'English source file is missing',
      })
    }
    return { errors, template: undefined, translations: [], completeness: [] }
  }

  const templateShapes = checkFile(template, errors)
  checkTemplate(template, templateShapes, errors)
  const templateKeys = [...template.messages.keys()]

  const translations: ValidatedLocale[] = []
  const completeness: LocaleCompleteness[] = []
  for (const file of files) {
    if (file === template) continue
    const shapes = checkFile(file, errors)
    checkTranslation(file, shapes, template, templateShapes, errors)

    const messages = new Map<string, string>()
    for (const key of templateKeys) {
      const value = file.messages.get(key)
      if (typeof value === 'string' && value.trim() !== '' && shapes.has(key))
        messages.set(key, value)
    }
    translations.push({ locale: file.locale, messages })
    completeness.push({
      locale: file.locale,
      translated: messages.size,
      total: templateKeys.length,
      missing: templateKeys.filter((key) => !messages.has(key)),
    })
  }

  const templateMessages = new Map<string, string>()
  for (const [key, value] of template.messages) {
    if (typeof value === 'string') templateMessages.set(key, value)
  }

  return {
    errors,
    template: { locale: TEMPLATE_LOCALE, messages: templateMessages },
    translations,
    completeness,
  }
}
