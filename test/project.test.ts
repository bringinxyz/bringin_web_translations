// The real messages/ and dist/ in this repository — the same as `npm run check`,
// so `npm test` alone tells a contributor whether their change is ready.

import assert from 'node:assert/strict'
import { it } from 'node:test'

import { buildDist } from '../src/build.ts'
import { staleDistFiles } from '../src/dist.ts'
import { validateProject } from '../src/validate.ts'

const root = process.cwd()

it('messages/ has no problems', () => {
  const { errors } = validateProject(root)
  assert.deepEqual(
    errors.map(
      (e) => `${e.path}${e.line === undefined ? '' : `:${e.line}`} ${e.key ?? ''} ${e.message}`,
    ),
    [],
  )
})

it('dist/ matches messages/ (run `npm run build` and commit dist/)', () => {
  const result = validateProject(root)
  if (result.errors.length > 0) return // reported by the test above
  assert.deepEqual(staleDistFiles(root, buildDist(result)), [])
})
