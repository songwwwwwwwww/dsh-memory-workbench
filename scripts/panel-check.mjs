/**
 * 面板 API 检查：不开 DSH，直接以假 req/res 打 webServer 路由。
 *
 *   node scripts/panel-check.mjs
 *
 * 覆盖 GET /state（配置视图）、POST /config（写配置 + 密钥只进凭据）、POST /test（探活）、
 * consent / promote / reject / 404 / 405，以及「密钥绝不出现在配置文件和响应里」这条红线。
 */
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import * as path from 'node:path'

const results = []
function check(name, ok, detail = '') {
  results.push({ name, ok })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || !detail ? '' : `\n      ${detail}`}`)
}

const home = await mkdtemp(path.join(tmpdir(), 'kb-panel-home-'))
const root = path.join(home, 'kbroot')
process.env.DSH_HOME = home

// 假 embedding 端点：8 维向量
globalThis.fetch = async (url, init) => {
  const target = String(url)
  if (target.endsWith('/models')) {
    return new Response(JSON.stringify({ data: [{ id: 'text-embedding-v4' }, { id: 'text-embedding-v3' }] }),
      { status: 200, headers: { 'content-type': 'application/json' } })
  }
  if (!target.endsWith('/embeddings')) throw new Error(`unexpected fetch: ${target}`)
  const body = JSON.parse(init.body)
  const input = Array.isArray(body.input) ? body.input : [body.input]
  const vec = new Array(8).fill(0).map((_, i) => (i + 1) / 10)
  return new Response(JSON.stringify({
    data: input.map(() => ({ embedding: vec })),
    usage: { prompt_tokens: 5, total_tokens: 5 },
  }), { status: 200, headers: { 'content-type': 'application/json' } })
}

const { registerPanelApi } = await import('../lib/panel.js')

let route = null
const storedCredentials = new Map()
let generationTest = null
const ctx = {
  effect: (body) => body(),
  get(name) {
    if (name === 'webServer') {
      return { register(definition) { route = definition; return () => {} } }
    }
    if (name === 'credentials') {
      return {
        resolve: async (ref) => (storedCredentials.has(ref) ? { value: storedCredentials.get(ref), source: 'file' } : undefined),
        describe: async (ref) => ({ configured: storedCredentials.has(ref), writable: true }),
        set: async (ref, value) => { storedCredentials.set(ref, value) },
      }
    }
    if (name === 'agentDefaultModel') return { currentSelection: () => ({ provider: 'host-default', model: 'default-chat' }) }
    if (name === 'llm') return {
      listProviders: () => [{ id: 'host-default', name: 'Default' }, { id: 'chat-provider', name: 'Chat' }],
      listModels: async (provider) => provider === 'chat-provider' ? [{ id: 'chat-model' }] : [],
      async *stream(options) {
        generationTest = { provider: options.provider, model: options.model, purpose: options.purpose }
        yield { type: 'text-delta', text: 'OK' }
        yield { type: 'finish', reason: { kind: 'stop' } }
      },
    }
    return undefined
  },
}

const live = {
  storageRoot: root,
  defaultKb: 'dsh',
  embeddingBaseURL: 'https://old.invalid/v1',
  embeddingModel: 'old-model',
  embeddingApiKeyEnv: 'KB_EMBED_API_KEY',
  embeddingBatchSize: 8,
  rerankBaseURL: '',
  rerankModel: '',
  rerankApiKeyEnv: 'KB_RERANK_API_KEY',
  rerankProtocol: 'dashscope',
  rerankTopN: 8,
  maxAnswerTokens: 256,
  chunkSize: 400,
  chunkOverlap: 40,
  autoRefine: true,
  maxNotesPerTurn: 2,
  minTurnChars: 10,
  consent: false,
  timeoutMs: 3000,
}

registerPanelApi({
  ctx,
  getConfig: () => live,
  applyConfig: (patch) => Object.assign(live, patch),
})
check('注册了 prefix 路由', route?.kind === 'prefix' && String(route?.path).startsWith('/@songwwwwwwwww/dsh-memory-workbench/api'))

function fakeRes() {
  const out = { status: 0, headers: null, body: '' }
  return {
    out,
    writeHead(status, headers) { out.status = status; out.headers = headers },
    end(body) { out.body = body },
  }
}

async function* bodyStream(payload) {
  if (payload !== undefined) yield Buffer.from(JSON.stringify(payload))
}

async function call(method, routePath, payload) {
  const res = fakeRes()
  const req = Object.assign(bodyStream(payload), { method, url: `/@songwwwwwwwww/dsh-memory-workbench/api${routePath}` })
  await route.handler(req, res)
  let json = null
  try { json = JSON.parse(res.out.body) } catch { json = null }
  return { ...res.out, json }
}

// ── 状态 ─────────────────────────────────────────────────────────────
const state = await call('GET', '/state')
check('GET /state 返回 200 JSON', state.status === 200 && state.json?.ok === true, state.body.slice(0, 160))
check('state 带配置视图（URL / 模型 / 是否已配密钥）',
  state.json?.config?.embeddingBaseURL === 'https://old.invalid/v1'
  && state.json?.config?.embeddingModel === 'old-model'
  && typeof state.json?.config?.embeddingKeyConfigured === 'boolean'
  && typeof state.json?.config?.rerankKeyConfigured === 'boolean')
check('state 不暴露凭据引用名（引用名只留在配置文件里）',
  !('embeddingApiKeyEnv' in (state.json?.config ?? {})) && !('rerankApiKeyEnv' in (state.json?.config ?? {}))
  && !state.body.includes('KB_EMBED_API_KEY'))
check('未配置密钥时 embeddingKeyConfigured=false', state.json?.config?.embeddingKeyConfigured === false)
check('state 不含任何密钥值', !/sk-|Bearer/.test(state.body))

// ── 改配置 + 写密钥 ───────────────────────────────────────────────────
const SECRET = 'sk-test-secret-123456'
const saved = await call('POST', '/config', {
  config: {
    embeddingBaseURL: 'https://new.example/v1',
    embeddingModel: 'qwen3.7-text-embedding',
    rerankBaseURL: 'https://new.example/rerank',
    rerankModel: 'gte-rerank-v2',
    rerankProtocol: 'dashscope',
    autoRefine: false,
  },
  apiKey: SECRET,
  rerankApiKey: 'rk-test-secret-999',
})
check('POST /config 成功', saved.json?.ok === true, saved.body.slice(0, 200))
check('配置热生效（活配置已更新）',
  live.embeddingModel === 'qwen3.7-text-embedding' && live.embeddingBaseURL === 'https://new.example/v1' && live.autoRefine === false)
check('向量密钥写进凭据服务', storedCredentials.get('KB_EMBED_API_KEY') === SECRET)
check('重排密钥写到自己的凭据（与向量密钥分开）',
  storedCredentials.get('KB_RERANK_API_KEY') === 'rk-test-secret-999'
  && storedCredentials.get('KB_EMBED_API_KEY') !== storedCredentials.get('KB_RERANK_API_KEY'))
check('两套密钥都不回显', !saved.body.includes(SECRET) && !saved.body.includes('rk-test-secret-999'))
check('响应不回显密钥', !saved.body.includes(SECRET))

const settingsRaw = await readFile(path.join(home, 'kb', 'settings.json'), 'utf8')
check('配置文件持久化了配置覆盖', settingsRaw.includes('qwen3.7-text-embedding') && settingsRaw.includes('https://new.example/v1'))
check('配置文件里没有任何密钥', !settingsRaw.includes(SECRET) && !/sk-/.test(settingsRaw))
check('保存后 state 报告密钥已配置', saved.json?.state?.config?.embeddingKeyConfigured === true)

// ── 探活 ─────────────────────────────────────────────────────────────
const tested = await call('POST', '/test', {})
check('POST /test 探活成功并回维度', tested.json?.ok === true && tested.json?.result?.dim === 8, tested.body.slice(0, 200))

// ── 评估路由 ─────────────────────────────────────────────────────────
const evalRoute = await call('POST', '/eval', {})
check('POST /eval 在空评估集时给建用例指引',
  evalRoute.json?.ok === true && /eval_bootstrap/.test(evalRoute.json?.message ?? ''),
  evalRoute.body.slice(0, 160))

// ── rerank 地址防呆 ────────────────────────────────────────────────
const { rerankUrlHint } = await import('../lib/http.js')
check('兼容模式 base 会被识别为「不是 rerank 端点」',
  /兼容模式/.test(rerankUrlHint({ ...live, rerankBaseURL: 'https://maas.example.com/compatible-mode/v1' })))
check('正确的 rerank 端点不误报',
  rerankUrlHint({ ...live, rerankBaseURL: 'https://x/api/v1/services/rerank/text-rerank/text-rerank' }) === '')

// ── 召回自测（先记录同意，search 会做外呼）───────────────────────────
await call('POST', '/consent', {})
const searchRes = await call('POST', '/search', { query: '测试查询' })
check('POST /search 返回命中结构', searchRes.json?.ok === true && Array.isArray(searchRes.json?.hits), searchRes.body.slice(0, 160))
const emptyQuery = await call('POST', '/search', { query: '   ' })
check('空搜索词被拒', emptyQuery.json?.ok === false, emptyQuery.body.slice(0, 120))

// ── rerank（dashscope 协议）端点与请求体形状 ──────────────────────────
const { rerankDocuments } = await import('../lib/http.js')
const REAL_RERANK = 'https://rerank.example.invalid/api/v1/services/rerank/text-rerank/text-rerank'
let rerankSeen = null
const rrFetch = globalThis.fetch
globalThis.fetch = async (url, init) => {
  rerankSeen = { url: String(url), body: JSON.parse(init.body), auth: init.headers && init.headers.authorization }
  return new Response(JSON.stringify({
    output: { results: [{ index: 2, relevance_score: 0.93 }, { index: 0, relevance_score: 0.61 }] },
  }), { status: 200, headers: { 'content-type': 'application/json' } })
}
const rrHits = await rerankDocuments(ctx, {
  ...live,
  rerankApiKeyEnv: 'KB_RERANK_API_KEY',
  rerankBaseURL: REAL_RERANK,
  rerankModel: 'qwen3.7-text-rerank',
}, '什么是文本排序模型', ['文档甲', '文档乙', '预训练语言模型对排序的影响'], 3)
globalThis.fetch = rrFetch
check('rerank 用完整端点、不重复拼 /rerank', rerankSeen?.url === REAL_RERANK, String(rerankSeen?.url))
check('rerank 请求体是 dashscope 形状（input.query/documents + parameters.top_n）',
  rerankSeen?.body?.input?.query === '什么是文本排序模型'
  && Array.isArray(rerankSeen?.body?.input?.documents)
  && rerankSeen?.body?.parameters?.top_n === 3
  && rerankSeen?.body?.model === 'qwen3.7-text-rerank',
  JSON.stringify(rerankSeen?.body))
check('rerank 用独立的凭据头', /^Bearer /.test(rerankSeen?.auth ?? ''), String(rerankSeen?.auth))
check('rerank 结果按 relevance_score 排序', rrHits?.[0]?.index === 2 && rrHits?.[0]?.score === 0.93, JSON.stringify(rrHits))

const scratchKey = 'draft-only-fixture-key'
const beforePreview = await readFile(path.join(home, 'kb', 'settings.json'), 'utf8')
let draftSeen = []
globalThis.fetch = async (url, init) => {
  draftSeen.push({ url: String(url), key: init.headers.authorization, body: init.body ? JSON.parse(init.body) : null })
  if (String(url).endsWith('/models')) return Response.json({ data: [{ id: 'draft-model' }] })
  if (String(url).endsWith('/rerank')) return Response.json({ results: [{ index: 0, relevance_score: 1 }] })
  if (String(url).includes('error.invalid')) return new Response('echo ' + scratchKey, { status: 401 })
  return Response.json({ data: [{ embedding: [0.2, 0.4] }] })
}
const vectorDraft = { embeddingBaseURL: 'https://draft.invalid/v1', embeddingModel: 'draft-model' }
const disallowed = await call('POST', '/models', { target: 'embedding', draft: vectorDraft })
check('未保存地址跨域时不转发已保存密钥', disallowed.json?.ok === false && draftSeen.length === 0)
const listedDraft = await call('POST', '/models', { target: 'embedding', draft: vectorDraft, key: scratchKey })
check('向量选项使用未保存的地址和临时密钥', listedDraft.json?.models?.[0] === 'draft-model' &&
  draftSeen[0]?.url === 'https://draft.invalid/v1/models' && draftSeen[0]?.key === 'Bearer ' + scratchKey)
const testedDraft = await call('POST', '/test', { target: 'embedding', draft: vectorDraft, key: scratchKey })
check('向量测试使用草稿模型且返回维度', testedDraft.json?.result?.dim === 2 && draftSeen.at(-1).body.model === 'draft-model')
const rejectedDraft = await call('POST', '/test', { target: 'embedding', draft: { ...vectorDraft, embeddingBaseURL: 'https://error.invalid/v1' }, key: scratchKey })
check('上游错误回显临时密钥时面板会脱敏', rejectedDraft.json?.ok === false && !rejectedDraft.body.includes(scratchKey))
const rerankDraft = { rerankBaseURL: 'https://rank.invalid/v1/rerank/', rerankProtocol: 'cohere', rerankModel: 'rank-draft' }
const listedRank = await call('POST', '/models', { target: 'rerank', draft: rerankDraft, key: scratchKey })
check('兼容重排目录复用当前草稿地址', listedRank.json?.models?.length === 1 && draftSeen.at(-1)?.url === 'https://rank.invalid/v1/models')
const testedRank = await call('POST', '/test', { target: 'rerank', draft: { ...rerankDraft, rerankBaseURL: 'https://rank.invalid/v1/rerank' }, key: scratchKey })
check('重排测试使用草稿模型及所选协议', testedRank.json?.ok && draftSeen.at(-1).body.model === 'rank-draft' &&
  Array.isArray(draftSeen.at(-1).body.documents))
const beforeNative = draftSeen.length
const nativeRank = await call('POST', '/models', { target: 'rerank', draft: { ...rerankDraft, rerankBaseURL: REAL_RERANK, rerankProtocol: 'dashscope' }, key: scratchKey })
check('百炼原生重排没有目录时快速回退手填', nativeRank.json?.models?.length === 0 && draftSeen.length === beforeNative)
globalThis.fetch = rrFetch
const generationProviders = await call('POST', '/models', { target: 'generation' })
const generationModels = await call('POST', '/models', { target: 'generation', provider: 'chat-provider' })
check('生成模型使用 DSH 提供方目录并显示默认模型', generationProviders.json?.providers?.length === 2 &&
  generationProviders.json?.fallback?.model === 'default-chat' && generationModels.json?.models?.[0] === 'chat-model')
const testedDefault = await call('POST', '/test', { target: 'generation', draft: { generationProvider: '', generationModel: '' } })
check('跟随 DSH 时测试默认模型', testedDefault.json?.ok && generationTest?.model === 'default-chat')
const testedGeneration = await call('POST', '/test', { target: 'generation', draft: { generationProvider: 'chat-provider', generationModel: 'chat-model' } })
check('指定生成提供方和模型可在保存前测试', testedGeneration.json?.ok &&
  generationTest?.provider === 'chat-provider' && generationTest?.model === 'chat-model' && generationTest?.purpose === 'kb-test')
check('列出和试连均不写设置或凭据', beforePreview === await readFile(path.join(home, 'kb', 'settings.json'), 'utf8') &&
  ![...storedCredentials.values()].includes(scratchKey))

// ── 密钥防呆：密钥粘进普通字段要拒绝 ──────────────────────────────────
const leak = await call('POST', '/config', { config: { generationModel: 'sk-live-abcdefghijklmnop123456' } })
check('密钥粘进模型名被拒', leak.json?.ok === false && /密钥/.test(leak.json?.message ?? ''), leak.body.slice(0, 160))
const leakUrl = await call('POST', '/config', { config: { embeddingBaseURL: 'sk-live-abcdefghijklmnop123456' } })
check('密钥粘进 URL 被拒', leakUrl.json?.ok === false, leakUrl.body.slice(0, 160))

// ── 分库选择策略 ─────────────────────────────────────────────────────
const { selectKbs } = await import('../lib/kb.js')
const pick = selectKbs({ ...live, globalKb: 'global', projectKbPrefix: 'proj-' }, 'F:/codex')
check('有项目目录时：写入项目库、检索项目+总库',
  /^proj-codex-[a-f0-9]{12}$/.test(pick.writeKb) && pick.readKbs[0] === pick.writeKb && pick.readKbs[1] === 'global',
  JSON.stringify(pick))
const pickNoCwd = selectKbs({ ...live, globalKb: 'global' }, undefined)
check('无会话目录时只搜/写总库', pickNoCwd.writeKb === 'global' && pickNoCwd.readKbs.length === 1 && pickNoCwd.readKbs[0] === 'global',
  JSON.stringify(pickNoCwd))
const pickExplicit = selectKbs({ ...live, globalKb: 'global' }, 'F:/codex', 'team-x')
check('显式 kb 时只用它', pickExplicit.writeKb === 'team-x' && pickExplicit.readKbs.length === 1, JSON.stringify(pickExplicit))
const pickWeird = selectKbs({ ...live, globalKb: 'global' }, path.join(home, 'My Cool Project!'))
check('目录名会安全化成合法库名', /^proj-[a-z0-9._-]+$/.test(pickWeird.writeKb), pickWeird.writeKb)
const { mkdir, writeFile } = await import('node:fs/promises')
const projectA = path.join(home, 'a', 'firmware')
const projectB = path.join(home, 'b', 'firmware')
const worktree = path.join(home, 'a-worktree')
const gitWorktree = path.join(projectA, '.git', 'worktrees', 'testing')
await mkdir(gitWorktree, { recursive: true })
await mkdir(worktree, { recursive: true })
await writeFile(path.join(worktree, '.git'), 'gitdir: ' + gitWorktree)
await writeFile(path.join(gitWorktree, 'commondir'), '../..')
const pickedA = selectKbs(live, projectA).writeKb
check('同名工作区保持隔离', pickedA !== selectKbs(live, projectB).writeKb)
check('Git 子目录和 worktree 共享项目标识', pickedA === selectKbs(live, path.join(projectA, 'src')).writeKb &&
  pickedA === selectKbs(live, worktree).writeKb)
check('别名从旧库读取并覆盖子目录，中文目录单独分库',
  selectKbs({ ...live, projectKbAliases: { [projectA]: 'proj-original' } }, path.join(projectA, 'src')).writeKb === 'proj-original' &&
  /^proj-workspace-[a-f0-9]{12}$/.test(selectKbs(live, path.join(home, '中文')).writeKb))

// ── 库分类 ───────────────────────────────────────────────────────────
check('库带 kind 分类（global / project / other）',
  state.json.libraries.every((item) => ['global', 'project', 'other'].includes(item.kind)),
  JSON.stringify(state.json.libraries.map((l) => l.name + ':' + l.kind)))

// ── 模型列表 ─────────────────────────────────────────────────────────
const models = await call('POST', '/models', { target: 'embedding' })
check('POST /models 列出网关模型', models.json?.ok === true && models.json?.models?.includes('text-embedding-v4'), models.body.slice(0, 160))

// ── 自动审批 ─────────────────────────────────────────────────────────
// 详细设置参数可保存并热生效
const params = await call('POST', '/config', { config: { chunkSize: 900, chunkOverlap: 90, embeddingBatchSize: 6, rerankTopN: 4, maxAnswerTokens: 512, minTurnChars: 80, maxNotesPerTurn: 2, timeoutMs: 45000 } })
check('详细设置参数可保存并热生效',
  params.json?.ok === true && live.chunkSize === 900 && live.chunkOverlap === 90
  && live.embeddingBatchSize === 6 && live.rerankTopN === 4 && live.timeoutMs === 45000,
  JSON.stringify({ chunkSize: live.chunkSize, batch: live.embeddingBatchSize, timeout: live.timeoutMs }))

const approve = await call('POST', '/config', { config: { autoApprove: true, autoApproveMinConfidence: 0.65 } })
check('自动审批开关与阈值可保存（小数不取整）',
  approve.json?.ok === true && live.autoApprove === true && live.autoApproveMinConfidence === 0.65,
  JSON.stringify({ autoApprove: live.autoApprove, threshold: live.autoApproveMinConfidence }))
const approveBad = await call('POST', '/config', { config: { autoApproveMinConfidence: 1.5 } })
check('越界阈值被拒', approveBad.json?.ok === false, approveBad.body.slice(0, 160))

// ── 引用名不可从请求体改（只能改文件）────────────────────────────────
const refAttempt = await call('POST', '/config', { config: { embeddingApiKeyEnv: 'HACKED_REF' } })
check('请求体改不动凭据引用名', refAttempt.json?.ok === true && live.embeddingApiKeyEnv === 'KB_EMBED_API_KEY',
  JSON.stringify(live.embeddingApiKeyEnv))

// ── 非法配置 ─────────────────────────────────────────────────────────
const bad = await call('POST', '/config', { config: { rerankProtocol: 'nope' } })
check('非法 rerankProtocol 被拒', bad.json?.ok === false && /rerankProtocol/.test(bad.json?.message ?? ''), bad.body.slice(0, 160))
const badNum = await call('POST', '/config', { config: { chunkSize: 5 } })
check('越界数字被拒', badNum.json?.ok === false, badNum.body.slice(0, 160))

// ── URL 归一化 & 报错提示 ────────────────────────────────────────────
const { embedTexts } = await import('../lib/http.js')
const seen = []
const realFetch = globalThis.fetch
globalThis.fetch = async (url, init) => { seen.push(String(url)); return realFetch(url, init) }
await embedTexts(ctx, { ...live, embeddingBaseURL: 'https://gw.example/compatible-mode/v1/embeddings' }, ['probe'])
globalThis.fetch = realFetch
check('baseURL 误带 /embeddings 不会重复拼接', seen[0] === 'https://gw.example/compatible-mode/v1/embeddings', seen[0])

process.env.K = 'test-key-for-offline-check'
const failCtx = { get: () => undefined }
globalThis.fetch = async () => new Response(JSON.stringify({
  error: { message: 'url error, please check url！', type: 'invalid_request_error' },
}), { status: 400, headers: { 'content-type': 'application/json' } })
let hintMsg = ''
try {
  await embedTexts(failCtx, { ...live, embeddingApiKeyEnv: 'K', embeddingModel: 'wrong-model' }, ['x'])
} catch (error) {
  hintMsg = error.message
}
globalThis.fetch = realFetch
check('400 报错附带模型名候选与实参', /模型名/.test(hintMsg) && /text-embedding-v4/.test(hintMsg) && /实际请求/.test(hintMsg), hintMsg.slice(0, 200))
check('报错里不含密钥', !hintMsg.includes('sk-'))

// ── 同意 / 待审 / 错误路由 ────────────────────────────────────────────
const consent = await call('POST', '/consent', {})
check('POST /consent 记录同意', consent.json?.ok === true && consent.json?.state?.consent === true)
// 自动审批：直接调 remember，模拟自动提炼产出的条目
const { remember } = await import('../lib/kb.js')
const autoMsg = await remember(ctx, { ...live }, {
  content: '自动审批测试：达阈值的自动提炼条目应直接进主库，不再停在待审区。',
  kind: 'fact',
  confidence: 0.8,
  source: { origin: 'auto-refine', sessionId: 's-test', turn: 1, evidence: 'user-quote' },
})
check('达阈值且有原句证据的自动条目直接进主库', /已自动审批发布/.test(autoMsg), autoMsg)
const notesRaw = JSON.parse(await readFile(path.join(root, 'dsh', 'notes.json'), 'utf8'))
check('条目确实进了 notes.json', notesRaw.notes.some((n) => n.content.includes('自动审批测试')), `notes=${notesRaw.notes.length}`)
const stagingRaw2 = await readFile(path.join(root, 'dsh', 'staging.json'), 'utf8').then((r) => JSON.parse(r), () => ({ items: [] }))
check('没有残留在待审区', stagingRaw2.items.length === 0, `staged=${stagingRaw2.items.length}`)

const lowMsg = await remember(ctx, { ...live }, {
  content: '高置信度但无用户原句证据：应留在待审区等人工审批。',
  kind: 'note',
  confidence: 0.99,
  source: { origin: 'auto-refine' },
})
check('缺少用户原句证据的高置信度结论仍进待审区', /待审区/.test(lowMsg), lowMsg)

const promote = await call('POST', '/promote', { kb: 'dsh' })
check('promote 把低置信度条目提升进主库', promote.json?.ok === true && /已提升 1 条/.test(promote.json?.message ?? ''), promote.body.slice(0, 160))
const promoteEmpty = await call('POST', '/promote', { kb: 'dsh' })
check('待审区清空后 promote 给明确提示', promoteEmpty.json?.ok === true && /待审区是空的/.test(promoteEmpty.json?.message ?? ''))
const reject = await call('POST', '/reject', { kb: 'dsh' })
check('POST /reject 可用', reject.json?.ok === true)
await remember(ctx, live, { kb: 'proj-ui', content: '界面回归：项目库里有一条需要独立审核的记忆。' })
const autoReview = await call('GET', '/state')
check('右栏和主界面优先返回有待审条目的库', autoReview.json?.staging?.kb === 'proj-ui' && autoReview.json?.staging?.total === 1)
const pickedReview = await call('GET', '/state?kb=dsh')
check('审核界面可以指定库，空库也保留选中状态', pickedReview.json?.staging?.kb === 'dsh' && pickedReview.json?.staging?.total === 0)
const scopedReject = await call('POST', '/reject', { kb: 'proj-ui', all: true })
check('审核操作返回目标库的更新状态', scopedReject.json?.state?.staging?.kb === 'proj-ui' && scopedReject.json?.state?.staging?.total === 0)
const exactSearch = await call('POST', '/search', { query: '自动审批测试', exact: true, kbs: ['dsh'] })
check('字面检索按指定库返回模式标记和完整正文', exactSearch.json?.exact === true &&
  exactSearch.json?.hits?.[0]?.kb === 'dsh' && exactSearch.json.hits[0].content.includes('自动审批测试'))
const missing = await call('POST', '/nope', {})
check('未知动作 404', missing.status === 404)
const badMethod = await call('DELETE', '/state')
check('不支持的方法 405', badMethod.status === 405)

await rm(home, { recursive: true, force: true })
const failed = results.filter((item) => !item.ok)
console.log(`\n${results.length - failed.length}/${results.length} passed`)
if (failed.length > 0) {
  console.error(`failed: ${failed.map((item) => item.name).join(' | ')}`)
  process.exit(1)
}
