// The development-only pseudo-locale (`en-XA`). Every English message is
// accented, bracketed and stretched by ~35%:
//
//   "Try again"  →  "[Ţŕý åĝåîñ ····]"
//
// Text that still reads as plain English in this locale is not coming from the
// package, and a layout that breaks here will break in German. Placeholders,
// plurals and tags are left untouched so the message still renders.

import { type MessageFormatElement, TYPE } from '@formatjs/icu-messageformat-parser'
import { printAST } from '@formatjs/icu-messageformat-parser/printer.js'

import { parseMessage } from './icu.ts'

export const PSEUDO_LOCALE = 'en-XA'

const ACCENTS: Record<string, string> = {
  a: 'å',
  b: 'ƀ',
  c: 'ç',
  d: 'ð',
  e: 'é',
  f: 'ƒ',
  g: 'ĝ',
  h: 'ĥ',
  i: 'î',
  j: 'ĵ',
  k: 'ķ',
  l: 'ļ',
  m: 'ɱ',
  n: 'ñ',
  o: 'ö',
  p: 'þ',
  q: 'ǫ',
  r: 'ŕ',
  s: 'š',
  t: 'ţ',
  u: 'û',
  v: 'ṽ',
  w: 'ŵ',
  x: 'ẋ',
  y: 'ý',
  z: 'ž',
  A: 'Å',
  B: 'Ɓ',
  C: 'Ç',
  D: 'Ð',
  E: 'É',
  F: 'Ƒ',
  G: 'Ĝ',
  H: 'Ĥ',
  I: 'Î',
  J: 'Ĵ',
  K: 'Ķ',
  L: 'Ļ',
  M: 'Ṁ',
  N: 'Ñ',
  O: 'Ö',
  P: 'Þ',
  Q: 'Ǫ',
  R: 'Ŕ',
  S: 'Š',
  T: 'Ţ',
  U: 'Û',
  V: 'Ṽ',
  W: 'Ŵ',
  X: 'Ẋ',
  Y: 'Ý',
  Z: 'Ž',
}

const accent = (text: string): string => text.replace(/[A-Za-z]/g, (c) => ACCENTS[c] ?? c)

function transform(elements: readonly MessageFormatElement[]): {
  ast: MessageFormatElement[]
  length: number
} {
  let length = 0
  const ast = elements.map((element): MessageFormatElement => {
    switch (element.type) {
      case TYPE.literal:
        length += element.value.length
        return { type: TYPE.literal, value: accent(element.value) }
      case TYPE.tag: {
        const inner = transform(element.children)
        length += inner.length
        return { ...element, children: inner.ast }
      }
      case TYPE.plural:
      case TYPE.select: {
        // Stretch by the longest branch, so every branch gets the same padding.
        let longest = 0
        const options: typeof element.options = {}
        for (const [key, option] of Object.entries(element.options)) {
          const inner = transform(option.value)
          longest = Math.max(longest, inner.length)
          options[key] = { ...option, value: inner.ast }
        }
        length += longest
        return { ...element, options }
      }
      default:
        return element
    }
  })
  return { ast, length }
}

export function pseudoLocalize(message: string): string {
  const parsed = parseMessage(message)
  if (!parsed.ok) throw new Error(`cannot pseudo-localize a broken message: ${parsed.error}`)
  const { ast, length } = transform(parsed.ast)
  const padding = '·'.repeat(Math.max(1, Math.ceil(length * 0.35)))
  return printAST([
    { type: TYPE.literal, value: '[' },
    ...ast,
    { type: TYPE.literal, value: ` ${padding}]` },
  ])
}
