import { appendFileSync } from 'node:fs'

import type { Issue, LocaleCompleteness } from './validate.ts'

const inGitHubActions = process.env['GITHUB_ACTIONS'] === 'true'

function escapeAnnotation(text: string): string {
  return text.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A')
}

export function printIssues(errors: readonly Issue[]): void {
  for (const error of errors) {
    const where = `${error.path}${error.line === undefined ? '' : `:${error.line}`}`
    const what = error.key === undefined ? error.message : `"${error.key}": ${error.message}`
    console.error(`✗ ${where}  ${what}`)
    if (inGitHubActions) {
      const line = error.line === undefined ? '' : `,line=${error.line}`
      console.log(`::error file=${error.path}${line}::${escapeAnnotation(what)}`)
    }
  }
}

export function completenessTable(rows: readonly LocaleCompleteness[]): string {
  if (rows.length === 0) return 'Only English so far — no translations to report.\n'
  const lines = ['| Language | Translated | Missing |', '| --- | --- | --- |']
  for (const row of rows) {
    const percent = row.total === 0 ? 100 : Math.floor((row.translated / row.total) * 100)
    lines.push(
      `| \`${row.locale}\` | ${row.translated} / ${row.total} (${percent}%) | ${row.missing.length} |`,
    )
  }
  return `${lines.join('\n')}\n`
}

/** Writes to the GitHub Actions job summary when running in CI; no-op locally. */
export function writeJobSummary(markdown: string): void {
  const path = process.env['GITHUB_STEP_SUMMARY']
  if (path !== undefined && path !== '') appendFileSync(path, markdown)
}
