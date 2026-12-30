import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { ENGINES, PROBE_NAMES, matrixHasFailures, runProbeMatrix } from './browser-probe-runner.mjs'

const repoRoot = resolve(fileURLToPath(new URL('../../', import.meta.url)))
const args = process.argv.slice(2)

function values(flag) {
  const found = []
  for (let index = 0; index < args.length; index += 1) {
    const value = args[index]
    if (value === flag) {
      assert.ok(index + 1 < args.length, `${flag} requires a value`)
      found.push(args[(index += 1)])
    } else if (value.startsWith(`${flag}=`)) {
      found.push(value.slice(flag.length + 1))
    }
  }
  return found
}

const engineValues = values('--engine')
assert.ok(engineValues.length <= 1, 'pass one --engine value')
const engine = engineValues[0] ?? 'chromium'
assert.ok(ENGINES.includes(engine), `engine must be one of ${ENGINES.join(', ')}`)

const onlyValues = values('--only').flatMap((value) => value.split(','))
const only = onlyValues.map((value) => value.trim()).filter(Boolean)
for (const name of only) assert.ok(PROBE_NAMES.includes(name), `unknown probe ${name}`)

const outValues = values('--out')
assert.ok(outValues.length <= 1, 'pass one --out path')
let outPath = outValues[0]
if (outPath) {
  outPath = resolve(outPath)
  assert.ok(
    outPath !== repoRoot && !outPath.startsWith(`${repoRoot}${sep}`),
    'raw probe output must be outside the repository'
  )
  mkdirSync(resolve(outPath, '..'), { recursive: true })
} else {
  const dir = mkdtempSync(join(tmpdir(), 'liquid-glass-matrix-'))
  outPath = join(dir, `matrix-${engine}.json`)
}

let matrix
try {
  matrix = await runProbeMatrix({ engine, only: only.length > 0 ? only : undefined })
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error))
  process.exit(1)
}

console.log(JSON.stringify(matrix, null, 2))
writeFileSync(outPath, `${JSON.stringify(matrix, null, 2)}\n`)
const failed = matrixHasFailures(matrix)
for (const result of matrix.results) {
  const status = result.errors.length > 0 || result.checks <= 0 ? 'FAIL' : 'PASS'
  console.log(
    `${status} ${engine} ${result.name}: ${result.checks} checks, ${result.durationMs}ms, ${result.errors.length} errors`
  )
  for (const error of result.errors) console.log(`  ${error}`)
}
console.log(`Wrote ${outPath}`)
if (failed) process.exitCode = 1
