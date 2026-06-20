import { spawnSync } from 'node:child_process'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

// Package root derived from this file's location (like build.ts) — the gate must work from any
// process cwd, including worktrees with a different directory layout.
const PKG_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')

// Rebuild, then fail if committed emitted artifacts changed. This is a gate: any spawn failure
// (missing binary, nonzero exit) must fail CLOSED — never report "no drift" on a broken check.
const build = spawnSync('npx', ['tsx', join(PKG_ROOT, 'src/build/build.ts')], {
  stdio: 'inherit',
  cwd: PKG_ROOT,
})
if (build.error) {
  process.stderr.write(`check-drift: build spawn failed: ${build.error.message}\n`)
  process.exit(1)
}
if (build.status !== 0) {
  process.stderr.write(`check-drift: build exited with status ${build.status}\n`)
  process.exit(1)
}

// Use porcelain status (not `git diff`) so untracked emitted files are caught too. Run git inside
// the package dir (`-C`) with package-relative pathspecs — no repo-layout assumptions.
const res = spawnSync('git', ['-C', PKG_ROOT, 'status', '--porcelain', '--', 'patterns', 'schemas'], {
  encoding: 'utf8',
})
if (res.error) {
  process.stderr.write(`check-drift: git spawn failed: ${res.error.message}\n`)
  process.exit(1)
}
if (res.status !== 0) {
  if (res.stderr) process.stderr.write(res.stderr)
  process.stderr.write(`check-drift: git exited with status ${res.status}\n`)
  process.exit(1)
}
const dirty = res.stdout.trim()
if (dirty) {
  process.stderr.write(dirty + '\n')
  process.stderr.write('\nDRIFT: emitted artifacts differ from committed. Run `npm run build` and commit.\n')
  process.exit(1)
}
console.log('no drift')
