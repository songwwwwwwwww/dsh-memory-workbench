/**
 * 系统提示词检查：验证注入的文案「该说的说了、不该说的不出现」。
 *
 *   node scripts/prompt-check.mjs
 *
 * 关键行为：
 * · 未同意出站时，文案要提示 agent 先让用户点同意，而不是去调必然报错的工具；
 * · 同意后文案要说明自动提炼/自动审批的实际状态；
 * · promptInjection:false 时必须返回空串（真的关掉，不是少一行）。
 */
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import * as path from 'node:path'

const results = []
function check(name, ok, detail = '') {
  results.push({ name, ok })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || !detail ? '' : `\n      ${detail}`}`)
}

const home = await mkdtemp(path.join(tmpdir(), 'kb-prompt-home-'))
process.env.DSH_HOME = home

const { registerPrompt } = await import('../lib/prompt.js')
const { writeRuntimeSettings } = await import('../lib/store.js')

let section = null
const ctx = {
  effect: (body) => body(),
  get(name) {
    if (name === 'systemPrompt') {
      return { section(spec) { section = spec; return () => {} } }
    }
    return undefined
  },
}

const config = {
  storageRoot: path.join(home, 'kbroot'),
  defaultKb: 'dsh',
  autoRefine: true,
  autoApprove: false,
  autoApproveMinConfidence: 0.7,
  promptInjection: true,
  promptAppend: '',
  consent: false,
  embeddingModel: 'm',
  embeddingBaseURL: 'https://x/v1',
  embeddingApiKeyEnv: 'K',
  chunkSize: 400,
  chunkOverlap: 40,
  maxAnswerTokens: 256,
  rerankProtocol: 'dashscope',
  rerankTopN: 8,
  timeoutMs: 1000,
}

registerPrompt({ ctx, getConfig: () => config }, () => 0)
check('注册了 systemPrompt section', section?.name === 'tool:dsh-memory-workbench' && Number.isFinite(section?.order), JSON.stringify({ name: section?.name, order: section?.order }))
check('排在 web 工具之后（order 2300）', section?.order === 2300, String(section?.order))

const beforeConsent = await section.text({})
check('历史问题先查记忆并以现行证据为准', /depends on prior decisions/.test(beforeConsent) && /workspace evidence first/.test(beforeConsent))
const softwareRule = beforeConsent.split('\n').find(line => line.startsWith('- Software:')) ?? ''
check('软件、CLI 和插件用法主动查库', /kb_search.*before answering.*software.*CLI.*plugin/.test(softwareRule))
check('用软件名加操作目标检索，校验版本且未命中有回退', /Query the name and goal/.test(softwareRule) &&
  /Verify version; on a miss, check current help or docs/.test(softwareRule))
check('当前指令决定权限', /current instructions and user authorization govern actions/i.test(beforeConsent))
check('查证据可字面查找或读取原文', /exact:true/.test(beforeConsent) && /kb_library get/.test(beforeConsent))
check('提示用 replaceId 取代旧条目', /replaceId/.test(beforeConsent) && /replace/.test(beforeConsent))
check('只保存已验证且可复用的结论', /verified/.test(beforeConsent) && /reusable/.test(beforeConsent))
check('默认待审，发布须有用户要求', /stage by default/i.test(beforeConsent) && /publish:true.*current user/.test(beforeConsent))
check('写明两层库：项目库 + 总库', /project KB/.test(beforeConsent) && /global KB/.test(beforeConsent))
check('提示按需跨库', /widen with `kbs` only when relevant/.test(beforeConsent))
check('未同意时仍可查本地，按需取得同意', /not approved yet/.test(beforeConsent) && /literal search/.test(beforeConsent) && /Ask for consent/.test(beforeConsent))
check('未同意时不承诺自动提炼', !/- Auto:/.test(beforeConsent))
check('提示跳过密钥', /never include secrets/i.test(beforeConsent))
check('文案足够短（< 1350 字符）', beforeConsent.length < 1350, `${beforeConsent.length} chars`)

await writeRuntimeSettings({ consent: { at: Date.now(), version: 1 } })
const afterConsent = await section.text({})
check('同意后不再出现 Consent 警告', !/Consent:/.test(afterConsent))
check('说明自动提炼进待审区', /stage notes for review/.test(afterConsent) && /Staged notes are not searchable/.test(afterConsent))

config.autoApprove = true
config.autoApproveMinConfidence = 0.8
const withApprove = await section.text({})
check('自动审批开时说明原句要求及置信度阈值', /0\.8/.test(withApprove) && /exact user quote/.test(withApprove), withApprove.slice(-220))

const withQueue = await (async () => {
  const { registerPrompt: rp } = await import('../lib/prompt.js')
  let s2 = null
  rp({ ctx: { get: () => ({ section(spec) { s2 = spec; return () => {} } }) }, getConfig: () => config }, () => 3)
  return s2.text({})
})()
check('后台任务不诱导重复检索', /current conversation directly/.test(withQueue) && !/retry/.test(withQueue), withQueue.slice(-160))

const { DEFAULT_RULES } = await import('../lib/prompt.js')
config.promptText = '[KB · custom]\n- Use kb_search before answering any design question.'
const withCustom = await section.text({})
check('promptText 整段替换内置规则', /custom/.test(withCustom) && !withCustom.includes(DEFAULT_RULES), withCustom.slice(0, 120))
check('整段替换后动态事实仍然生效', /eligible completed turns/.test(withCustom), withCustom.slice(-200))
config.promptText = ''

config.promptAppend = '本项目约定：所有方案先给取舍再给结论。'
const withAppend = await section.text({})
check('自定义追加文案生效', withAppend.includes('所有方案先给取舍再给结论'))

config.promptInjection = false
const off = await section.text({})
check('关掉注入时返回空串', off === '', JSON.stringify(off.slice(0, 40)))

await rm(home, { recursive: true, force: true })
const failed = results.filter((item) => !item.ok)
console.log(`\n${results.length - failed.length}/${results.length} passed`)
if (failed.length > 0) {
  console.error(`failed: ${failed.map((item) => item.name).join(' | ')}`)
  process.exit(1)
}
