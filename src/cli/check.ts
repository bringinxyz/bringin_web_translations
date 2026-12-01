// `npm run check` — everything CI checks about the translations:
// the .arb files are valid, translations match English, and dist/ is up to date.

import { buildDist } from '../build.ts'
import { staleDistFiles } from '../dist.ts'
import { completenessTable, printIssues, writeJobSummary } from '../report.ts'
import { validateProject } from '../validate.ts'

const root = process.cwd()
const result = validateProject(root)

if (result.errors.length > 0) {
  printIssues(result.errors)
  console.error(`\n${result.errors.length} problem(s). See CONTRIBUTING.md for the rules.`)
  writeJobSummary(`### Translations\n\n${result.errors.length} problem(s) — see the annotations.\n`)
  process.exit(1)
}

const table = completenessTable(result.completeness)
console.log(
  `✓ ${(result.template?.messages.size ?? 0).toString()} English strings, all translations valid.\n`,
)
console.log(table)
writeJobSummary(`### Translations\n\n${table}`)

const stale = staleDistFiles(root, buildDist(result))
if (stale.length > 0) {
  const message = `dist/ is out of date (${stale.join(', ')}). Run \`npm run build\` and commit dist/.`
  console.error(`✗ ${message}`)
  if (process.env['GITHUB_ACTIONS'] === 'true') {
    console.log(
      `::error::${message} No Node.js installed? Say so in the pull request and a maintainer will do it.`,
    )
  }
  process.exit(1)
}
console.log('✓ dist/ is up to date.')
