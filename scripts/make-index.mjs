/**
 * 生成市场索引 index.json（format 1）。
 *
 *   GIT_URL=https://github.com/<you>/dsh-memory-workbench node scripts/make-index.mjs
 *
 * 市场没有提交门户：把这份 index.json 放到任意静态托管（GitHub Pages 即可），
 * 用户在 DSH 里加这个 URL 当索引源就能装。
 * 版本号必须唯一，source 用 git + 完整 commit，这样别人装到的是可复现的快照。
 */
import { execFileSync } from 'node:child_process'
import { readFile, writeFile } from 'node:fs/promises'

const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'))
const repoUrl = (process.env.GIT_URL
  ?? (typeof pkg.repository === 'object' ? pkg.repository.url : pkg.repository)
  ?? '').replace(/^git\+/, '').replace(/\.git$/, '')

if (!/^https?:\/\//.test(repoUrl) || !repoUrl.includes('/')) {
  console.error('缺少仓库地址：设置 GIT_URL=https://github.com/<you>/<repo>，或在 package.json 里写 repository.url')
  process.exit(1)
}

let commit = ''
try {
  commit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: new URL('..', import.meta.url), encoding: 'utf8' }).trim()
} catch {
  console.error('拿不到 git commit：先在仓库里 git init && git commit')
  process.exit(1)
}

const index = {
  format: 1,
  title: 'dsh-memory-workbench',
  plugins: [
    {
      name: pkg.name,
      title: '记忆工作台',
      description: pkg.description,
      homepage: repoUrl,
      repository: repoUrl,
      versions: [
        {
          version: pkg.version,
          publishTimestamp: Math.floor(Date.now() / 1000),
          source: { type: 'git', url: repoUrl, commit, path: '' },
          engines: { dsh: pkg.engines?.dsh ?? '>=0.2.2-rc.5' },
        },
      ],
    },
  ],
}

await writeFile(new URL('../index.json', import.meta.url), `${JSON.stringify(index, null, 2)}\n`, 'utf8')
console.log(`index.json written: ${pkg.name}@${pkg.version} @ ${commit.slice(0, 8)}`)
