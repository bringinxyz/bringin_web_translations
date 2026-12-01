// Reading .arb files. An .arb file is JSON: `"key": "message"` pairs, an
// `"@@locale"` line, and optional `"@key": { … }` metadata blocks.

import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

export const TEMPLATE_LOCALE = 'en'

/** Language codes only (`de`, `fr`, `pt`), no country variants — same as the mobile package. */
export const LOCALE_CODE = /^[a-z]{2,3}$/

export interface PlaceholderMeta {
  readonly type?: string
  readonly example?: string
  readonly description?: string
}

export interface MessageMeta {
  readonly description?: string
  readonly placeholders?: Readonly<Record<string, PlaceholderMeta>>
}

export interface ArbFile {
  /** Locale taken from the file name (`de.arb` → `de`). */
  readonly locale: string
  /** Path relative to the project root, for error messages. */
  readonly path: string
  /** Raw file text, used to point errors at a line. */
  readonly source: string
  /** The value of `"@@locale"`, if present. */
  readonly declaredLocale: unknown
  /** Messages in file order. */
  readonly messages: ReadonlyMap<string, unknown>
  /** `@key` metadata blocks, keyed by the message key (without the `@`). */
  readonly metadata: ReadonlyMap<string, unknown>
}

export interface ArbReadError {
  readonly path: string
  readonly message: string
}

export function readArb(root: string, fileName: string): ArbFile | ArbReadError {
  const path = join('messages', fileName)
  const locale = fileName.slice(0, -'.arb'.length)
  let source: string
  try {
    source = readFileSync(join(root, path), 'utf8')
  } catch (error) {
    return { path, message: `cannot read the file: ${String(error)}` }
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(source)
  } catch (error) {
    return {
      path,
      message: `not valid JSON (${error instanceof Error ? error.message : String(error)}). Check for a missing comma or quote.`,
    }
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { path, message: 'the file must be one JSON object: { "key": "text", … }' }
  }

  const messages = new Map<string, unknown>()
  const metadata = new Map<string, unknown>()
  let declaredLocale: unknown
  for (const [key, value] of Object.entries(parsed)) {
    // Other global ARB attributes (`@@last_modified`, …) are allowed and ignored.
    if (key === '@@locale') declaredLocale = value
    else if (key.startsWith('@@')) continue
    else if (key.startsWith('@')) metadata.set(key.slice(1), value)
    else messages.set(key, value)
  }
  return { locale, path, source, declaredLocale, messages, metadata }
}

export function listArbFiles(root: string): string[] {
  return readdirSync(join(root, 'messages'))
    .filter((name) => name.endsWith('.arb'))
    .sort()
}

/** 1-based line of `"key":` in the file, for CI annotations. */
export function lineOf(file: ArbFile, key: string): number | undefined {
  const needle = `${JSON.stringify(key)}:`
  const index = file.source.indexOf(needle)
  if (index === -1) return undefined
  return file.source.slice(0, index).split('\n').length
}
