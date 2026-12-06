/**
 * 评估集检查：建用例 → 跑分 → 指标是否算对。
 *
 *   node scripts/eval-check.mjs
 *
 * 不打网络：embedding 用确定性哈希桩，复现「查询=原文 → 命中自己」与
 * 「期望 id 不存在 → 从计分中排除」两种情形，验证 hit@1 / MRR / recall 的口径。
 */
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import * as path from 'node:path'

const results = []
function check(name, ok, detail = '') {
  results.push({ name, ok })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || !detail ? '' : `\n      ${detail}`}`)
}

const DIM = 8
const vecOf = (text) => {
  const v = new Array(DIM).fill(0)
  for (let i = 0; i < text.length; i += 1) v[i % DIM] += (text.charCodeAt(i) % 31) / 31
  const norm = Math.sqrt(v.reduce((s, x) => s + x * x, 0)) || 1
  return v.map((x) => x / norm)
}
globalThis.fetch = async (url, init) => {
  const target = String(url)
  if (!target.endsWith('/embeddings')) throw new Error(`unexpected fetch: ${target}`)
  const body = JSON.parse(init.body)
  const input = Array.isArray(body.input) ? body.input : [body.input]
  return new Response(JSON.stringify({
    data: input.map((text) => ({ embedding: vecOf(String(text)) })),
    usage: { prompt_tokens: 5, total_tokens: 5 },
  }), { status: 200, headers: { 'content-type': 'application/json' } })
}

const home = await mkdtemp(path.join(tmpdir(), 'kb-eval-home-'))
const root = path.join(home, 'kbroot')
process.env.DSH_HOME = home

const { remember } = await import('../lib/kb.js')
const { addEvalCase, readEvalFile, runEval, formatEvalReport } = await import('../lib/eval.js')

const ctx = { get: (n) => n === 'credentials' ? { resolve: async () => ({ value: 'test-key', source: 'file' }) } : undefined }
const config = {
  storageRoot: root, defaultKb: 'global', globalKb: 'global', projectKbPrefix: 'proj-',
  embeddingBaseURL: 'https://example.invalid/v1', embeddingModel: 'm', embeddingApiKeyEnv: 'K', embeddingBatchSize: 8,
  rerankBaseURL: '', rerankModel: '', rerankProtocol: 'dashscope', rerankTopN: 8,
  maxAnswerTokens: 256, chunkSize: 400, chunkOverlap: 40, autoRefine: true, maxNotesPerTurn: 2, minTurnChars: 10,
  generationProvider: 'test', generationModel: 'test-model',
  consent: true, timeoutMs: 3000,
}

const one = '工具结果渲染必须写成 render(args, value)，否则界面恒定显示 object Object'
const two = '知识库按会话工作目录自动选项目库，写入默认落在 proj 前缀的库里'
await remember(ctx, config, { content: one, publish: true, kb: 'global', kind: 'fact' })
await remember(ctx, config, { content: two, publish: true, kb: 'global', kind: 'fact' })
await remember(ctx, config, { content: '这个问题只由项目库回答', publish: true, kb: 'proj-test', kind: 'fact' })

// 正向用例：查询与原文一致 → 应命中自己
await addEvalCase(root, { query: one, expect: ['__placeholder__'] })
let file = await readEvalFile(root)
check('用例写入 eval.json', file.cases.length === 1 && file.cases[0].query === one, JSON.stringify(file.cases.map((c) => c.query)))
check('用例文件在存储根', JSON.parse(await readFile(path.join(root, 'eval.json'), 'utf8')).cases.length === 1)

// 用真实 note id 修正期望（模拟用户先搜后加）
const notesFile = JSON.parse(await readFile(path.join(root, 'global', 'notes.json'), 'utf8'))
const noteOne = notesFile.notes.find((n) => n.content === one)
const noteTwo = notesFile.notes.find((n) => n.content === two)
file.cases[0].expect = [noteOne.id]
const { writeEvalFile } = await import('../lib/eval.js')
await writeEvalFile(root, file.cases)

await addEvalCase(root, { query: '一个必然对不上的问题 xyzzy', expect: ['nonexistent-id'] })
const dup = await addEvalCase(root, { query: one, expect: [noteTwo.id] })
check('同一 query 再加会合并 expect 而不是新增用例', dup.expect.includes(noteOne.id) && dup.expect.includes(noteTwo.id) && (await readEvalFile(root)).cases.length === 2,
  JSON.stringify(dup.expect))

const [projectNote] = JSON.parse(await readFile(path.join(root, 'proj-test', 'notes.json'), 'utf8')).notes
await addEvalCase(root, { query: projectNote.content, expect: [projectNote.id] })
const report = await runEval(ctx, config, { k: 5 })
check('只计分检索范围内且目标存在的用例', report.total === 1, String(report.total))
check('正向用例 top1 命中', report.cases[0].hitAt1 === true, JSON.stringify(report.cases[0]))
check('失效目标和范围外目标分别报告', report.unavailable.some(x => x.skipped && x.missing.includes('nonexistent-id')) &&
  report.unavailable.some(x => x.skipped && x.outsideScope.includes(projectNote.id)))
check('无效用例不拉低命中率和 MRR', report.hitAt1 === 1 && report.mrr === 1 && report.recallAtK === 1)
check('失效目标不进入检索失败清单', report.failures.length === 0)

const projectReport = await runEval(ctx, config, { k: 1, kbs: ['proj-test', 'global'], rerank: false })
check('显式检索范围纳入项目库目标', projectReport.total === 2 && projectReport.cases.some(c => c.topHit?.id === projectNote.id))
check('多目标 recall 按返回条数计算', projectReport.cases.find(c => c.query === one)?.recall === 0.5)

const text = formatEvalReport(report)
check('报告含指标和目标诊断', /评估：1 条用例/.test(text) && /top1 100\.0%/.test(text) && /跳过 2 条/.test(text), text.slice(0, 200))

await addEvalCase(root, { query: two, expect: [noteOne.id] })
const missReport = await runEval(ctx, config, { k: 1 })
check('有效目标未命中仍计入失败和 MRR', missReport.total === 2 && missReport.failures[0]?.query === two &&
  missReport.mrr === 0.5 && /实际前 1 无命中/.test(formatEvalReport(missReport)))

const empty = await runEval(ctx, { ...config, storageRoot: path.join(home, 'nope') }, { k: 5 })
check('空评估集给出建用例的指引', empty.total === 0 && /eval_bootstrap/.test(formatEvalReport(empty)))

// ── bootstrap：用生成模型按笔记造问题（假 llm）──────────────────────
const { bootstrapEval, writeEvalFile: writeAgain } = await import('../lib/eval.js')
await writeAgain(root, [])
const llmCtx = {
  get: (n) => {
    if (n === 'credentials') return { resolve: async () => ({ value: 'k', source: 'file' }) }
    if (n === 'llm') {
      return {
        async *stream() {
          const payload = JSON.stringify([{ id: noteOne.id, query: '为什么工具输出会显示 object Object？' }])
          yield { type: 'text-delta', index: 0, text: payload }
          yield { type: 'usage', usage: { inputTokens: 10, outputTokens: 5 } }
          yield { type: 'finish', reason: { kind: 'stop' } }
        },
      }
    }
    return undefined
  },
}
const boot = await bootstrapEval(llmCtx, config, 2)
check('bootstrap 按笔记生成用例', boot.added === 1 && boot.skipped === 0, JSON.stringify(boot))
const afterBoot = await readEvalFile(root)
check('bootstrap 用例带 origin 与正确期望', afterBoot.cases[0]?.origin === 'bootstrap' && afterBoot.cases[0]?.expect[0] === noteOne.id,
  JSON.stringify(afterBoot.cases[0]))

const badCtx = {
  get: (n) => n === 'llm' ? { async *stream() {
    yield { type: 'text-delta', index: 0, text: '抱歉我无法生成' }
    yield { type: 'finish', reason: { kind: 'stop' } }
  } } : (n === 'credentials' ? { resolve: async () => ({ value: 'k' }) } : undefined),
}
let bootError = ''
try { await bootstrapEval(badCtx, config, 2) } catch (error) { bootError = error.message }
check('模型返回非 JSON 时明确报错、不写脏用例', /JSON/.test(bootError) && (await readEvalFile(root)).cases.length === 1, bootError)

await rm(home, { recursive: true, force: true })
const failed = results.filter((item) => !item.ok)
console.log(`\n${results.length - failed.length}/${results.length} passed`)
if (failed.length > 0) {
  console.error(`failed: ${failed.map((item) => item.name).join(' | ')}`)
  process.exit(1)
}
