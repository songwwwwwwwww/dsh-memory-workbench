/**
 * 召回评估集：证明「改切片 / 换模型 / 开精排」到底是变好还是变坏。
 *
 * 存哪里：`<storageRoot>/eval.json`，跟库走而不跟插件走——换机器时评估集一起搬。
 *
 * 一条用例 = { id, query, expect: [noteId...] }。
 * expect 支持多个 id（同一个问题可能几条都算对），打分用「最佳命中」。
 *
 * 用例从哪来：
 * · 手动 `kb_library({action:"eval_add"})`；
 * · 自动 `kb_library({action:"eval_bootstrap"})`——让生成模型给每条笔记写一个「它能回答的问题」，
 *   期望命中就是那条笔记本身。这类用例偏简单（问题由内容反推），适合做回归而不是能力上限。
 */
import { readFile } from 'node:fs/promises'
import * as path from 'node:path'
import type { KbConfig } from './config.js'
import { completeText } from './http.js'
import * as KB from './kb.js'
import * as S from './store.js'

export interface EvalCase {
  id: string
  query: string
  /** 期望命中的 note id（任一命中即算对） */
  expect: string[]
  /** 生成方式：manual / bootstrap */
  origin?: 'manual' | 'bootstrap'
  createdAt: number
}

export interface EvalFile {
  version: 1
  updatedAt: number
  cases: EvalCase[]
}

export interface EvalCaseResult {
  id: string
  query: string
  expect: string[]
  /** 期望条目在结果里的最好名次（1 起；0 = 没进前 k） */
  rank: number
  hitAt1: boolean
  reciprocalRank: number
  recall: number
  topHit?: { id: string; score: number; kb: string; content: string }
}

export interface EvalReport {
  total: number
  k: number
  unavailable: Array<{ query: string; missing: string[]; outsideScope: string[]; skipped: boolean }>
  hitAt1: number
  mrr: number
  recallAtK: number
  rerankUsed: boolean
  elapsedMs: number
  cases: EvalCaseResult[]
  failures: EvalCaseResult[]
}

const EMPTY: EvalFile = { version: 1, updatedAt: 0, cases: [] }

export function evalFilePath(root: string): string {
  return path.join(root, 'eval.json')
}

export async function readEvalFile(root: string): Promise<EvalFile> {
  try {
    const parsed = JSON.parse(await readFile(evalFilePath(root), 'utf8')) as EvalFile
    if (Array.isArray(parsed?.cases)) return parsed
    throw new Error('eval.json 缺少有效的 cases 数组。')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
    return { ...EMPTY, cases: [] }
  }
}

export async function writeEvalFile(root: string, cases: EvalCase[]): Promise<EvalFile> {
  const file: EvalFile = { version: 1, updatedAt: Date.now(), cases }
  await S.writeJson(evalFilePath(root), file)
  return file
}

export async function addEvalCase(
  root: string,
  input: { query: string; expect: string[]; origin?: 'manual' | 'bootstrap' },
): Promise<EvalCase> {
  const query = input.query.trim()
  if (query === '') throw new Error('query 不能为空')
  const expect = [...new Set(input.expect.map((id) => id.trim()).filter(Boolean))]
  if (expect.length === 0) throw new Error('expect 至少要给一个 note id（用 kb_search 拿 id）')
  return S.withWriteLock(evalFilePath(root), async () => {
    const file = await readEvalFile(root)
    const duplicate = file.cases.find((item) => item.query === query)
    if (duplicate) {
      duplicate.expect = [...new Set([...duplicate.expect, ...expect])]
      await writeEvalFile(root, file.cases)
      return duplicate
    }
    const item: EvalCase = {
      id: S.newId(),
      query,
      expect,
      origin: input.origin ?? 'manual',
      createdAt: Date.now(),
    }
    file.cases.push(item)
    await writeEvalFile(root, file.cases)
    return item
  })
}

/** 校验基准目标，再对当前检索范围内的用例计分。 */
export async function runEval(ctx: any, config: KbConfig, options: { k?: number; kbs?: string[]; rerank?: boolean } = {}): Promise<EvalReport> {
  const store = await KB.storeContext(config)
  const file = await readEvalFile(store.root)
  const k = Math.min(Math.max(Math.trunc(options.k ?? 5), 1), 20)
  const started = Date.now()
  const scope = new Set((options.kbs?.length ? options.kbs : KB.selectKbs(config, undefined).readKbs).map(S.assertKbName))
  const known = new Set<string>()
  const inScope = new Set<string>()
  for (const name of file.cases.length ? await S.listKbNames(store.root) : []) {
    for (const note of await S.readNotes(S.kbDir(store.root, name))) {
      known.add(note.id)
      if (scope.has(name)) inScope.add(note.id)
    }
  }
  const results: EvalCaseResult[] = []
  const unavailable: EvalReport['unavailable'] = []
  let rerankUsed = false

  for (const item of file.cases) {
    const expect = item.expect.filter((id) => inScope.has(id))
    const missing = item.expect.filter((id) => !known.has(id))
    const outsideScope = item.expect.filter((id) => known.has(id) && !inScope.has(id))
    if (missing.length || outsideScope.length) {
      unavailable.push({ query: item.query, missing, outsideScope, skipped: expect.length === 0 })
    }
    if (!expect.length) continue
    const outcome = await KB.search(ctx, config, { query: item.query, k, kbs: [...scope], rerank: options.rerank })
    if (outcome.usedRerank) rerankUsed = true
    const ids = outcome.hits.map((hit) => hit.note.id)
    let rank = 0
    for (let i = 0; i < ids.length; i += 1) {
      if (expect.includes(ids[i]!)) {
        rank = i + 1
        break
      }
    }
    const hit = rank === 0 ? undefined : outcome.hits[rank - 1]
    results.push({
      id: item.id,
      query: item.query,
      expect,
      rank,
      hitAt1: rank === 1,
      reciprocalRank: rank === 0 ? 0 : 1 / rank,
      recall: expect.filter((id) => ids.includes(id)).length / expect.length,
      topHit: hit ? { id: hit.note.id, score: hit.score, kb: hit.kb, content: hit.note.content } : undefined,
    })
  }

  const total = results.length
  const report: EvalReport = {
    total,
    k,
    unavailable,
    hitAt1: total === 0 ? 0 : results.filter((r) => r.hitAt1).length / total,
    mrr: total === 0 ? 0 : results.reduce((sum, r) => sum + r.reciprocalRank, 0) / total,
    recallAtK: total === 0 ? 0 : results.reduce((sum, r) => sum + r.recall, 0) / total,
    rerankUsed,
    elapsedMs: Date.now() - started,
    cases: results,
    failures: results.filter((r) => r.rank === 0),
  }
  return report
}

/** 报告转人话（工具输出 / 面板共用）。 */
export function formatEvalReport(report: EvalReport): string {
  if (report.total === 0 && report.unavailable.length === 0) {
    return [
      '评估集是空的。两种建法：',
      '· kb_library({action:"eval_bootstrap", limit:20}) —— 让模型按现有笔记生成问题',
      '· kb_library({action:"eval_add", query:"…", expect:["note-id"]}) —— 手动加一条',
    ].join('\n')
  }
  const pct = (value: number): string => `${(value * 100).toFixed(1)}%`
  const lines = report.total > 0 ? [
    `评估：${report.total} 条用例 · top1 ${pct(report.hitAt1)} · MRR ${report.mrr.toFixed(3)} · recall@k ${pct(report.recallAtK)}`,
    `排序：${report.rerankUsed ? '向量 + rerank' : '纯向量'} · 总耗时 ${report.elapsedMs}ms`,
  ] : ['当前范围没有可计分的用例。']
  if (report.unavailable.length > 0) {
    lines.push('', `目标条目缺失或不在检索范围内：${report.unavailable.length} 条用例（跳过 ${report.unavailable.filter((item) => item.skipped).length} 条）`)
    for (const item of report.unavailable.slice(0, 8)) {
      const details = [
        item.missing.length ? `目标不存在 ${item.missing.join(', ')}` : '',
        item.outsideScope.length ? `库不在范围内 ${item.outsideScope.join(', ')}` : '',
      ].filter(Boolean)
      lines.push(`· "${item.query}" → ${details.join('；')}`)
    }
  }
  if (report.failures.length > 0) {
    lines.push('', `未命中 ${report.failures.length} 条：`)
    for (const item of report.failures.slice(0, 8)) {
      lines.push(`· "${item.query}" → 期望 ${item.expect.join(', ')}，实际前 ${report.k} 无命中`)
    }
  } else if (report.total > 0) {
    lines.push('', '全部用例都在前 k 内命中。')
  }
  return lines.join('\n')
}

const BOOTSTRAP_SYSTEM = [
  'You write retrieval-evaluation questions for a knowledge base.',
  'Given a note, write ONE natural question (in the note\u2019s own language) that this note answers.',
  'The question must be something a user would actually ask — not a restatement of the note, and it must not contain the note\u2019s wording verbatim.',
  'Output a JSON array: [{"id":"<note id>","query":"<question>"}]. No prose, no code fences.',
].join('\n')

/**
 * 用生成模型按笔记造问题。采样最近 limit 条（新知识更有代表性）。
 * @returns 新建的用例数
 */
export async function bootstrapEval(
  ctx: any,
  config: KbConfig,
  limit: number,
): Promise<{ added: number; skipped: number }> {
  await KB.ensureConsent(config)
  const store = await KB.storeContext(config)
  const kbName = S.assertKbName(config.globalKb || config.defaultKb)
  const state = await S.loadKb(store.root, kbName)
  if (state.notes.length === 0) throw new Error(`总库 ${kbName} 是空的，没有素材可生成用例`)

  const batch = state.notes.slice(-Math.min(Math.max(limit, 1), 40))
  const input = batch
    .map((note) => `id=${note.id}\n${note.content.slice(0, 500)}`)
    .join('\n\n---\n\n')
  const outcome = await completeText(ctx, config, {
    system: BOOTSTRAP_SYSTEM,
    prompt: `Notes:\n\n${input}\n\nWrite one question per note, up to ${batch.length}.`,
    maxTokens: Math.min(2048, 120 + batch.length * 60),
    purpose: 'kb-eval',
  })

  const text = outcome.text.trim().replace(/^```(?:json)?\s*/i, '').replace(/```$/, '')
  const start = text.indexOf('[')
  const end = text.lastIndexOf(']')
  if (start < 0 || end <= start) throw new Error('模型没有返回 JSON 数组，未生成用例')
  let rows: unknown
  try {
    rows = JSON.parse(text.slice(start, end + 1))
  } catch {
    throw new Error('模型返回的 JSON 无法解析，未生成用例')
  }
  if (!Array.isArray(rows)) throw new Error('模型返回的不是数组，未生成用例')

  const known = new Set(state.notes.map((note) => note.id))
  let added = 0
  let skipped = 0
  for (const row of rows) {
    if (!row || typeof row !== 'object') { skipped += 1; continue }
    const record = row as Record<string, unknown>
    const id = typeof record.id === 'string' ? record.id.trim() : ''
    const query = typeof record.query === 'string' ? record.query.trim() : ''
    if (!known.has(id) || query.length < 6) { skipped += 1; continue }
    await addEvalCase(store.root, { query, expect: [id], origin: 'bootstrap' })
    added += 1
  }
  return { added, skipped }
}
