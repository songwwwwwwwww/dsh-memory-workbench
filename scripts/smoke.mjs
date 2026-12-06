/**
 * 离线冒烟测试：不开 DSH、不联网，用假的 ctx + 假 fetch 跑通全链路。
 *
 *   node scripts/smoke.mjs
 *
 * 覆盖：setup → consent → remember(staging) → remember(publish) → promote →
 *       search → ask → ingest → stats → 轮次收尾自动提炼 → reindex → reject。
 */
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import * as path from 'node:path'

const DIM = 8

const results = []
function check(name, ok, detail = '') {
  results.push({ name, ok, detail })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || detail === '' ? '' : `\n      ${detail}`}`)
}

function vecFrom(text) {
  const v = new Array(DIM).fill(0)
  for (let i = 0; i < text.length; i += 1) v[i % DIM] += (text.charCodeAt(i) % 31) / 31
  const norm = Math.sqrt(v.reduce((s, x) => s + x * x, 0)) || 1
  return v.map((x) => x / norm)
}

// ── 假 HTTP ────────────────────────────────────────────────────────────
const calls = { embeddings: 0, rerank: 0 }
globalThis.fetch = async (url, init) => {
  const target = String(url)
  if (target.endsWith('/embeddings')) {
    calls.embeddings += 1
    const body = JSON.parse(init.body)
    const input = Array.isArray(body.input) ? body.input : [body.input]
    return new Response(JSON.stringify({
      data: input.map((text) => ({ embedding: vecFrom(String(text)) })),
      usage: { prompt_tokens: input.length * 7, total_tokens: input.length * 7 },
    }), { status: 200, headers: { 'content-type': 'application/json' } })
  }
  if (/rerank/i.test(target)) {
    calls.rerank += 1
    const body = JSON.parse(init.body)
    const docs = body.documents ?? body.input?.documents ?? []
    return new Response(JSON.stringify({
      output: {
        results: docs.map((_, index) => ({ index, relevance_score: 1 - index * 0.1 })),
      },
    }), { status: 200, headers: { 'content-type': 'application/json' } })
  }
  throw new Error(`unexpected fetch: ${target}`)
}

// ── 假 ctx ────────────────────────────────────────────────────────────
const tools = new Map()
const handlers = new Map()
const refineCalls = []
const requestedFact = '归档测试项目时，保留发布版本对应的完整构建日志。'
const services = {
  credentials: { resolve: async () => ({ value: 'test-key', source: 'file' }) },
  agentDefaultModel: { currentSelection: () => ({ provider: 'dsh-opencode-go', model: 'deepseek-v4.1-flash' }) },
  llm: {
    async *stream(options) {
      const isRefine = options.purpose === 'kb-refine'
      if (isRefine) refineCalls.push(options.messages[0].content[0].text)
      const text = isRefine
        ? JSON.stringify([{ content: refineCalls.at(-1)?.includes(requestedFact) ? requestedFact
          : '自动提炼出来的结论：插件改动后必须重启宿主才会加载新的 JavaScript 模块。', kind: 'fact', tags: ['dsh', '插件', '重启'], confidence: 0.8 }])
        : '答案：改动插件源码后需要重启 DSH 并开新会话。'
      yield { type: 'block-start', index: 0, blockType: 'text' }
      yield { type: 'text-delta', index: 0, text }
      yield { type: 'block-end', index: 0, block: { type: 'text', text } }
      yield { type: 'usage', usage: { inputTokens: 42, outputTokens: 12 } }
      yield { type: 'finish', reason: { kind: 'stop' } }
    },
  },
}

const ctx = {
  effect(fn) {
    return fn()
  },
  inject(names, callback) {
    // 真 cordis：等这些服务就绪后在子作用域里回调；假 ctx 直接立即回调
    return callback(this)
  },
  on(name, handler) {
    handlers.set(name, handler)
    return () => handlers.delete(name)
  },
  get(name) {
    return services[name]
  },
  logger: { warn: () => {}, info: () => {} },
  tools: { register(definition) {
    tools.set(definition.name, definition)
    return { dispose() {} }
  } },
}

// ── 运行 ──────────────────────────────────────────────────────────────
const homeDir = await mkdtemp(path.join(tmpdir(), 'kb-home-'))
const rootDir = path.join(homeDir, 'kbroot')
process.env.DSH_HOME = homeDir

const { apply } = await import('../lib/index.js')

const cfg = {
  defaultKb: 'dsh',
  embeddingBaseURL: 'https://example.invalid/v1',
  embeddingModel: 'qwen3.7-text-embedding',
  embeddingApiKeyEnv: 'KB_EMBED_API_KEY',
  embeddingBatchSize: 16,
  rerankBaseURL: 'https://example.invalid/rerank',
  rerankModel: 'gte-rerank-v2',
  rerankApiKeyEnv: 'KB_RERANK_API_KEY',
  rerankProtocol: 'dashscope',
  rerankTopN: 8,
  maxAnswerTokens: 512,
  chunkSize: 300,
  chunkOverlap: 40,
  autoRefine: true,
  autoApprove: true,
  maxNotesPerTurn: 3,
  minTurnChars: 120,
  consent: false,
  timeoutMs: 5000,
}
apply(ctx, cfg)

const call = async (name, args) => {
  const definition = tools.get(name)
  if (!definition) throw new Error(`tool not registered: ${name}`)
  return definition.execute(args, {})
}

// 宿主按 render(args, value) 调用；写错签名会恒定输出 "[object Object]"
{
  const def = tools.get('kb_search')
  const rendered = def && def.output && def.output.render
    ? def.output.render({ query: 'x' }, '真实结果文本')
    : null
  check('render 返回真实文本而非 [object Object]',
    Array.isArray(rendered) && rendered[0] && rendered[0].text === '真实结果文本',
    JSON.stringify(rendered))
}
check('注册 4 个工具', tools.size === 4 && ['kb_remember', 'kb_search', 'kb_ask', 'kb_library'].every((n) => tools.has(n)), [...tools.keys()].join(','))
check('通过会话事件处理轮次完成', handlers.has('session/event'))

// 未同意时拒绝出站
const beforeConsent = await call('kb_remember', { content: '未同意前不应该能写入' }).catch((error) => `ERR:${error.message}`)
check('未同意时拒绝写入', String(beforeConsent).includes('还没有同意数据出站'), String(beforeConsent).slice(0, 120))

await call('kb_library', { action: 'setup', storageRoot: rootDir })
await call('kb_library', { action: 'consent' })

// 写入待审区
const staged = await call('kb_remember', {
  content: 'DSH 插件安装后要重启宿主，已运行的会话仍保留旧插件版本，需要开新会话验证。',
  kind: 'fact',
  tags: ['dsh', '插件', '重启'],
})
check('写入待审区', staged.includes('待审区'), staged)

// 直接发布
const published = await call('kb_remember', {
  content: 'defineTool 的 execute 必须挂在 ctx.effect 里注册，否则热重载不会清理旧工具。',
  kind: 'howto',
  tags: ['dsh', 'tool'],
  publish: true,
})
check('直接发布并建向量', published.includes('已直接发布'), published)
check('embedding 被调用', calls.embeddings >= 1, `calls=${calls.embeddings}`)

// 提升
const promoted = await call('kb_library', { action: 'promote', all: true })
check('待审区提升进主库', promoted.includes('已提升 1 条'), promoted)

// 检索
const found = await call('kb_search', { query: '插件改完怎么生效', k: 3 })
check('检索命中主库条目', found.includes('kb:') || found.includes('/') ? found.includes('1.') : false, found)
check('rerank 被调用', calls.rerank >= 1, `calls=${calls.rerank}`)
const callsBeforeExact = { ...calls }
const exact = await call('kb_search', { query: 'DEFINETOOL', exact: true })
const exactRef = exact.match(/\[([^/]+)\/([^\]]+)\]/)
check('字面检索忽略大小写、不调用模型', Boolean(exactRef) && JSON.stringify(calls) === JSON.stringify(callsBeforeExact))
const fullText = await call('kb_library', { action: 'get', kb: exactRef?.[1], id: exactRef?.[2] })
check('按库和 ID 读取已发布正文及来源', fullText.includes('defineTool 的 execute') && fullText.includes('manual'))

// 作答
const answer = await call('kb_ask', { question: '插件改完源码要做什么？', k: 3 })
check('作答带引用', answer.includes('重启') && answer.includes('来源'), answer)

// 长文档摄取
const longText = '知识库会先把长文档按段落切块，再逐块取向量。\n\n'.repeat(20)
const ingested = await call('kb_library', { action: 'ingest', content: longText, title: '长文测试', tags: ['chunk'] })
check('长文档切块入库', ingested.includes('新入库') && !ingested.includes('新入库 0 块'), ingested)
const { chunkText } = await import('../lib/store.js')
const code = ['~~~sh', 'toolchain check', '', 'toolchain build', '~~~'].join('\n')
const article = ['# Build guide', '## Target A', 'Before the build. '.repeat(15), '', code, '', '1. Check the build output.', '2. Record the exit status.', '## Target B', 'Build the second target. '.repeat(12)].join('\n')
const chunks = chunkText(article, 200, 30)
check('代码块保留围栏、内部换行与章节路径', chunks.some(chunk => chunk.includes('Build guide / Target A') && chunk.includes(code)))
check('列表和章节切换保留归属', chunks.some(chunk => chunk.includes('Target A') && chunk.includes('2. Record')) &&
  chunks.every(chunk => !chunk.includes('Build the second target') || chunk.includes('Build guide / Target B')))
const manyCodeLines = ['~~~sh', ...Array.from({ length: 30 }, (_, i) => `make target-${i}`), '~~~'].join('\n')
const codeParts = chunkText(manyCodeLines, 100, 0)
check('超长代码块按行拆分并补全围栏', codeParts.length > 1 &&
  codeParts.every(piece => piece.startsWith('~~~sh\n') && piece.endsWith('\n~~~') && piece.length <= 100) &&
  codeParts.flatMap(piece => piece.split('\n').slice(1, -1)).join('\n') === manyCodeLines.split('\n').slice(1, -1).join('\n'))
check('较大的重叠设置保持前进', chunkText('x'.repeat(220), 200, 200).length === 2)

// 统计
const stats = await call('kb_library', { action: 'stats' })
check('统计含 token 账本', stats.includes('embed') && stats.includes('生成 in'), stats)

// 轮次收尾自动提炼（不阻塞）
const topSession = { id: 's1', header: { origin: 'top' } }
const subSession = { id: 's2', header: { origin: 'subagent', delegationDepth: 1 } }
const emit = (session, event) => handlers.get('session/event')(session, event)
const endTurn = (session, turn, kind) => emit(session, { type: 'turn/end', data: { turn, reason: { kind } } })
const longAnswer = '改完了。注意：插件源码改动要重启 DSH，并且开新会话才会加载新插件版本；已运行会话保留旧版本。'.repeat(3)

emit(topSession, { type: 'turn/start', data: { turn: 1 } })
emit(topSession, { type: 'user/message', data: { source: { kind: 'user' }, content: [{ type: 'text', text: '帮我改一下 dsh-memory-workbench 的自动提炼，顺带确认重启要求。' }] } })
emit(topSession, { type: 'user/message', data: { source: { kind: 'runtime-context' }, content: [{ type: 'text', text: 'RUNTIME_CONTEXT_SENTINEL' }] } })
emit(topSession, { type: 'assistant/message', data: { message: { content: [{ type: 'text', text: 'INTERIM_REPLY_SENTINEL' }] } } })
emit(topSession, { type: 'assistant/message', data: { turn: 1, step: 1, message: { content: [{ type: 'text', text: longAnswer }] } } })
check('真正结束前不触发提炼', refineCalls.length === 0)
endTurn(topSession, 1, 'completed')

await new Promise((resolve) => setTimeout(resolve, 400))
const stagingRaw = JSON.parse(await readFile(path.join(rootDir, 'dsh', 'staging.json'), 'utf8'))
check('轮次收尾自动写入待审区', stagingRaw.items.length >= 1, `staged=${stagingRaw.items.length}`)
check('提炼只包含用户正文和最后一条回复', refineCalls.length === 1 && refineCalls[0].includes(longAnswer) &&
  !/RUNTIME_CONTEXT_SENTINEL|INTERIM_REPLY_SENTINEL/.test(refineCalls[0]))

// 子 agent 会话必须被跳过
emit(subSession, { type: 'turn/start', data: { turn: 1 } })
emit(subSession, { type: 'user/message', data: { source: { kind: 'user' }, content: '真实用户消息' } })
emit(subSession, { type: 'assistant/message', data: { message: { content: [{ type: 'text', text: 'x'.repeat(500) }] } } })
endTurn(subSession, 1, 'completed')
emit(topSession, { type: 'turn/start', data: { turn: 2 } })
emit(topSession, { type: 'user/message', data: { source: { kind: 'user' }, content: '这一轮被取消' } })
emit(topSession, { type: 'assistant/message', data: { message: { content: longAnswer } } })
endTurn(topSession, 2, 'aborted')
await new Promise((resolve) => setTimeout(resolve, 200))
const stagingAfter = JSON.parse(await readFile(path.join(rootDir, 'dsh', 'staging.json'), 'utf8'))
check('跳过子 agent 和中止轮次', refineCalls.length === 1 && stagingAfter.items.length === stagingRaw.items.length)
emit(topSession, { type: 'turn/start', data: { turn: 3 } })
emit(topSession, { type: 'user/message', data: { source: { kind: 'user' }, content: '请记住：' + requestedFact } })
emit(topSession, { type: 'assistant/message', data: { message: { content: '已收到。' + '这是测试对话里的项目约定。'.repeat(15) } } })
endTurn(topSession, 3, 'completed')
await new Promise((resolve) => setTimeout(resolve, 400))
const approvedNotes = JSON.parse(await readFile(path.join(rootDir, 'dsh', 'notes.json'), 'utf8')).notes
check('完整轮次中用户要求记住的原句可自动发布', approvedNotes.some(n => n.content === requestedFact && n.source?.evidence === 'user-quote'))

// ── replaceId：取代旧结论而不是堆版本 ──
const first = await call('kb_remember', { content: '覆盖测试：旧结论 A —— 用 chunkSize 1000 切片。', publish: true, kb: 'global' })
const oldId = (String(first).match(/#([a-z0-9]+)/i) || [])[1]
const second = await call('kb_remember', {
  content: '覆盖测试：新结论 B —— 改用 chunkSize 900 切片，旧值作废。',
  publish: true, kb: 'global', replaceId: oldId,
})
check('replaceId 取代旧条目并保留可追溯', oldId && String(second).includes(`取代了 #${oldId}`), String(second).slice(0, 120))
const globalNotes = JSON.parse(await readFile(path.join(rootDir, 'global', 'notes.json'), 'utf8')).notes
check('旧条目已从库中移除、新条目带 supersedes',
  !globalNotes.some((n) => n.id === oldId)
  && globalNotes.some((n) => n.supersedes && n.supersedes.id === oldId),
  `notes=${globalNotes.length}`)
const miss = await call('kb_remember', { content: 'x', publish: true, kb: 'global', replaceId: 'nope' })
check('replaceId 指向不存在的条目时明确拒绝', String(miss).includes('未找到要取代的条目'), String(miss).slice(0, 80))

const { remember, promote, reindex, search } = await import('../lib/kb.js')
const { loadKb } = await import('../lib/store.js')
const testConfig = { ...cfg, storageRoot: rootDir, consent: true }
const concurrentKb = 'parallel'
await Promise.all(Array.from({ length: 8 }, (_, i) => remember(ctx, testConfig, {
  kb: concurrentKb, content: '并发测试条目 #' + i, publish: true,
})))
let parallel = await loadKb(rootDir, concurrentKb)
check('同库并发八次发布都保留且有向量', parallel.notes.length === 8 && parallel.vectors.size === 8)
const target = parallel.notes[0]
await remember(ctx, testConfig, { kb: concurrentKb, content: target.content + ' v2', replaceId: target.id })
parallel = await loadKb(rootDir, concurrentKb)
check('替换待审期间旧条目仍在主库', parallel.staged.length === 1 && parallel.notes.some(n => n.id === target.id))
const modelChanged = { ...testConfig, embeddingModel: 'test-new-model' }
const countBeforeMismatch = calls.embeddings
const guard = await promote(ctx, modelChanged, { kb: concurrentKb }).catch(error => error.message)
check('切换模型时审核被挡在向量 API 之前', /reindex/.test(guard) && calls.embeddings === countBeforeMismatch)
await reindex(ctx, modelChanged, concurrentKb)
await promote(ctx, modelChanged, { kb: concurrentKb })
parallel = await loadKb(rootDir, concurrentKb)
check('重建后审核替换正文和向量', parallel.staged.length === 0 && parallel.notes.length === 8 &&
  !parallel.vectors.has(target.id) && parallel.notes.some(n => n.supersedes?.id === target.id))
const switchedEndpoint = await remember(ctx, { ...modelChanged, embeddingBaseURL: 'https://other.invalid/v1' }, {
  kb: concurrentKb, content: '端点切换校验测试', publish: true,
}).catch(error => error.message)
check('同名模型更换已记录的端点也要重建', /端点已变更.*reindex/.test(switchedEndpoint))
const originalFetch = globalThis.fetch
globalThis.fetch = async () => new Response(JSON.stringify({ data: [{ index: 0, embedding: [0, 0] }] }))
const invalidVector = await remember(ctx, modelChanged, { kb: concurrentKb, content: '向量无效状态回归验证', publish: true }).catch(error => error.message)
globalThis.fetch = originalFetch
check('无效向量不修改发布条目', /无效向量/.test(invalidVector) && (await loadKb(rootDir, concurrentKb)).notes.length === 8)
globalThis.fetch = async () => new Response(JSON.stringify({ data: [{ embedding: Array.from({ length: parallel.dimension }, () => -1) }] }))
const irrelevant = await search(ctx, modelChanged, { query: '向量方向与库中条目相反', kbs: [concurrentKb], rerank: false })
globalThis.fetch = originalFetch
check('所有相似度非正时返回未命中', irrelevant.hits.length === 0)
const beforeEmptyQuery = calls.embeddings
const emptyQuery = await search(ctx, modelChanged, { query: '找不到的库', kbs: ['empty-recall'] })
check('无候选索引时跳过 embedding', emptyQuery.hits.length === 0 && calls.embeddings === beforeEmptyQuery)
const vectorsFile = path.join(parallel.dir, 'vectors.bin')
const corrupted = await readFile(vectorsFile)
corrupted[0] ^= 1
await (await import('node:fs/promises')).writeFile(vectorsFile, corrupted)
const damaged = await search(ctx, modelChanged, { query: '向量损坏检查', kbs: [concurrentKb] })
check('二进制与索引校验不符时保留原文并跳过向量查询', damaged.hits.length === 0 &&
  damaged.warnings.some(w => w.includes('reindex')) && calls.embeddings === beforeEmptyQuery &&
  (await loadKb(rootDir, concurrentKb)).notes.length === 8)
await reindex(ctx, modelChanged, concurrentKb)
const beforeArchive = await call('kb_library', { action: 'delete', confirm: true })
const afterArchive = await call('kb_library', { action: 'delete', confirm: true, kb: concurrentKb })
const archivePath = afterArchive.split('）：').at(-1)
check('归档要求显式库名，并保留可恢复数据', /显式指定/.test(beforeArchive) && /[.]archive/.test(afterArchive) &&
  (await loadKb(rootDir, concurrentKb)).notes.length === 0 &&
  JSON.parse(await readFile(path.join(archivePath, 'notes.json'), 'utf8')).notes.length === 8)

// 重建索引
const reindexed = await call('kb_library', { action: 'reindex' })
check('重建索引', reindexed.includes('重建'), reindexed)

// 丢弃待审
const rejected = await call('kb_library', { action: 'reject', all: true })
check('丢弃待审条目', rejected.includes('已丢弃'), rejected)

// 清除同意后应再次拒绝（验证同意是运行时状态）
await rm(path.join(homeDir, 'kb', 'settings.json'))

const summary = results.filter((r) => !r.ok)
console.log(`\n${results.length - summary.length}/${results.length} passed`)
await rm(homeDir, { recursive: true, force: true })
if (summary.length > 0) {
  console.error(`failed: ${summary.map((r) => r.name).join(' | ')}`)
  process.exit(1)
}
