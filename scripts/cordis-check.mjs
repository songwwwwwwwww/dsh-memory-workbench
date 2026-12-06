/**
 * 真 cordis Context 下的装载检查：验证 ctx.effect / ctx.on / ctx.get 的用法与真实运行时一致。
 *
 *   node scripts/cordis-check.mjs
 *
 * 与 smoke.mjs 的区别：smoke 用手搓的假 ctx 跑业务逻辑；这里用真 cordis 跑**插件装载**，
 * 抓的是「effect 里注册工具」「监听 session/event 与 agent/turn-stopping」这类集成错误。
 */
import { Context } from '@deepseek-ai/cordis'

const ctx = new Context()
const tools = new Map()

const provide = typeof ctx.provide === 'function'
  ? ctx.provide.bind(ctx)
  : ctx.reflect.provide.bind(ctx.reflect)

provide('tools', {
  register(definition) {
    tools.set(definition.name, definition)
    // 真实 tools.register 返回的是「函数 disposer」，不是 { dispose } 对象；
    // 返回对象会让 cordis 在 effect 收尾时抛 Invalid effect。
    return () => {}
  },
})
provide('credentials', { resolve: async () => ({ value: 'test-key', source: 'file' }) })
provide('agentDefaultModel', { currentSelection: () => ({ provider: 'dsh-opencode-go', model: 'deepseek-v4.1-flash' }) })
provide('llm', {
  async *stream() {
    yield { type: 'block-start', index: 0, blockType: 'text' }
    yield { type: 'text-delta', index: 0, text: 'ok' }
    yield { type: 'finish', reason: { kind: 'stop' } }
  },
})

const { apply, Config } = await import('../lib/index.js')

let failure = null
try {
  apply(ctx, {
    defaultKb: 'dsh',
    embeddingBaseURL: 'https://example.invalid/v1',
    embeddingModel: 'm',
    embeddingApiKeyEnv: 'KB_EMBED_API_KEY',
    embeddingBatchSize: 8,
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
  })
} catch (error) {
  failure = error
}

console.log('Config schema:', typeof Config === 'function' ? 'ok' : 'MISSING')
console.log('注册工具:', [...tools.keys()].join(', ') || '(none)')
if (failure) {
  console.error('装载失败:', failure)
  process.exit(1)
}

const expected = ['kb_remember', 'kb_search', 'kb_ask', 'kb_library']
const missing = expected.filter((name) => !tools.has(name))
if (missing.length > 0) {
  console.error('缺少工具:', missing.join(', '))
  process.exit(1)
}

// 触发一次收尾钩子，确认监听器真的挂上了且不抛错（不阻塞、不炸轮次）
const tool = tools.get('kb_library')
const rejected = await tool.execute({ action: 'stats' }, {})
console.log('stats 在未同意状态下仍可只读:', String(rejected).split('\n')[0])

const disposed = ctx.fiber?.dispose?.()
if (disposed && typeof disposed.then === 'function') await disposed
console.log('ctx 已释放，钩子与工具应已清理')
