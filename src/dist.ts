import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

export const DIST_DIR = 'dist'

/** Replace dist/ with exactly these files, so a removed language leaves nothing behind. */
export function writeDist(root: string, files: ReadonlyMap<string, string>): void {
  const dir = join(root, DIST_DIR)
  rmSync(dir, { recursive: true, force: true })
  mkdirSync(dir, { recursive: true })
  for (const [name, contents] of files) writeFileSync(join(dir, name), contents)
}

/** Names of files in dist/ that differ from a fresh build (missing, changed or extra). */
export function staleDistFiles(root: string, files: ReadonlyMap<string, string>): string[] {
  const dir = join(root, DIST_DIR)
  let onDisk: string[]
  try {
    onDisk = readdirSync(dir)
  } catch {
    onDisk = []
  }
  const stale = new Set<string>()
  for (const [name, contents] of files) {
    let current: string | undefined
    try {
      current = readFileSync(join(dir, name), 'utf8')
    } catch {
      current = undefined
    }
    if (current !== contents) stale.add(name)
  }
  for (const name of onDisk) if (!files.has(name)) stale.add(name)
  return [...stale].sort()
}
