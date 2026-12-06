import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const project = fileURLToPath(new URL('..', import.meta.url))
const npm = process.env.npm_execpath
assert(npm, 'Run through npm run verify:pack.')
const scratch = await mkdtemp(join(tmpdir(), 'dsh-kb-release-'))
const runNpm = (arguments_, cwd) => execFileSync(process.execPath, [npm, ...arguments_], { cwd, encoding: 'utf8' })
const archive = process.argv[2]
  ? resolve(process.argv[2])
  : join(scratch, JSON.parse(runNpm(['pack', '--json', '--pack-destination', scratch], project))[0].filename)

await writeFile(join(scratch, 'package.json'), '{"name":"dsh-kb-install-check","private":true}\n')
runNpm(['install', archive, '--ignore-scripts', '--no-audit', '--no-fund'], scratch)

const manifest = JSON.parse(await readFile(join(project, 'package.json'), 'utf8'))
const installed = join(scratch, 'node_modules', manifest.name)
const pkg = JSON.parse(await readFile(join(installed, 'package.json'), 'utf8'))
const entry = await import(pathToFileURL(join(installed, pkg.main)).href)
assert.equal(typeof entry.apply, 'function')
assert.equal(entry.name, manifest.name)
assert.equal(typeof entry.Config, 'function')
assert.equal(pkg.dsh.client.platform, 'web')
for (const file of [pkg.dsh.bundle.patch, pkg.exports['./client'], 'locale/en.json', 'locale/zh.json', 'docs/DETAIL.md', 'icon.svg', 'LICENSE']) {
  assert((await readFile(join(installed, file))).length > 0, 'Missing asset: ' + file)
}
const client = await readFile(join(installed, pkg.exports['./client']), 'utf8')
assert.match(client, /window\.__ModuleLoader__\.load/)
console.log('Verified clean installation and host import of ' + pkg.name + '@' + pkg.version)
console.log('Install check directory: ' + scratch)
