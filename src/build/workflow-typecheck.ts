import ts from 'typescript'
import { readdirSync, statSync } from 'node:fs'
import { join, dirname, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')

// Structural diagnostics that are unavoidable for the Workflow runtime format
// (top-level return + top-level await). Everything else is a real type error.
const ALLOW = new Set([1108, 1378, 1432])

function findWorkflowFiles(dir: string, acc: string[]): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) {
      findWorkflowFiles(full, acc)
    } else if (name.endsWith('.workflow.ts')) {
      acc.push(full)
    }
  }
  return acc
}

const workflows = findWorkflowFiles(join(ROOT, 'src'), [])
const globals = join(ROOT, 'src/sweep/workflow-globals.d.ts')
const rootFiles = [...workflows, globals]

const program = ts.createProgram(rootFiles, {
  strict: true,
  noUncheckedIndexedAccess: true,
  target: ts.ScriptTarget.ES2022,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  skipLibCheck: true,
  esModuleInterop: true,
  types: ['node'],
  noEmit: true,
})

const diagnostics = ts
  .getPreEmitDiagnostics(program)
  .filter((d) => !ALLOW.has(d.code))

if (diagnostics.length > 0) {
  for (const d of diagnostics) {
    const message = ts.flattenDiagnosticMessageText(d.messageText, '\n')
    if (d.file && d.start !== undefined) {
      const { line, character } = d.file.getLineAndCharacterOfPosition(d.start)
      const where = `${relative(ROOT, d.file.fileName)}:${line + 1}:${character + 1}`
      console.error(`TS${d.code} [${where}] ${message}`)
    } else {
      console.error(`TS${d.code} ${message}`)
    }
  }
  process.exit(1)
}

console.log(
  `workflow-typecheck: ${workflows.length} file(s) OK (only structural top-level-return/await tolerated)`,
)
