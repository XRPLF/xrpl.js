import { execFile } from 'node:child_process'
import { access } from 'node:fs/promises'
import path from 'node:path'
import { promisify } from 'node:util'

import { assert } from 'chai'

// Lists the runtime exports of the built package that Node's ESM loader can't
// see as named exports (`import { X } from 'xrpl'`).
const PROBE = `
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
const entry = process.argv[1]
const cjs = createRequire(import.meta.url)(entry)
const esm = await import(pathToFileURL(entry).href)
console.log(JSON.stringify(Object.keys(cjs).filter((key) => !(key in esm))))
`

describe('ESM named exports', function () {
  it('exposes every runtime export to named ESM imports', async function () {
    const entry = path.resolve(__dirname, '../dist/npm/index.js')
    await access(entry).catch(() => {
      assert.fail(`${entry} is missing: run npm run build`)
    })
    const { stdout } = await promisify(execFile)(process.execPath, [
      '--input-type=module',
      '--eval',
      PROBE,
      entry,
    ])

    assert.deepEqual(JSON.parse(stdout), [])
  })
})
