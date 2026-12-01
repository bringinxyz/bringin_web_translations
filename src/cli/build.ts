// `npm run build` — validate, then regenerate dist/. Commit dist/ afterwards.

import { buildDist } from '../build.ts'
import { writeDist } from '../dist.ts'
import { printIssues } from '../report.ts'
import { validateProject } from '../validate.ts'

const root = process.cwd()
const result = validateProject(root)

if (result.errors.length > 0) {
  printIssues(result.errors)
  console.error(`\nNot building: ${result.errors.length} problem(s) to fix first.`)
  process.exit(1)
}

const files = buildDist(result)
writeDist(root, files)
console.log(`✓ Wrote ${files.size} files to dist/. Commit them with your change.`)
