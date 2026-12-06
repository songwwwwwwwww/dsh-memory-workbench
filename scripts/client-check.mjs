/**
 * Client 半边装载检查：用假的 window.__ModuleLoader__ + 假 React 验证客户端接线。
 *
 *   node scripts/client-check.mjs
 *
 * 抓的是「模块格式写错」「slot / tab 类型注册参数不对」这类只能在浏览器里才炸的问题，
 * 提前在 Node 里断言掉。不做真实渲染（渲染要 React DOM，留给宿主验证）。
 */
import { readFile } from 'node:fs/promises'

const provided = []
let loaded = null
globalThis.window = {
  __ModuleLoader__: {
    load(spec) {
      loaded = spec
    },
  },
}

const ReactStub = {
  createElement: () => ({ $$stub: true }),
  useState: (initial) => [initial, () => {}],
  useEffect: () => {},
  useCallback: (fn) => fn,
  useMemo: (fn) => fn(),
  useRef: (value) => ({ current: value }),
}

const results = []
function check(name, ok, detail = '') {
  results.push({ name, ok })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || !detail ? '' : `\n      ${detail}`}`)
}

await import('../client/index.js')

check('模块经 __ModuleLoader__ 注册', loaded !== null && typeof loaded.factory === 'function')
check('模块 id 与包名一致', loaded?.id === '@songwwwwwwwww/dsh-memory-workbench', String(loaded?.id))

const exports = loaded.factory((name) => {
  if (name === 'react') return ReactStub
  throw new Error(`unexpected require: ${name}`)
})

check('导出 apply / inject', typeof exports.apply === 'function' && Array.isArray(exports.inject))
check('inject 声明了 sidebarRightTabs 与 slots',
  exports.inject?.includes('sidebarRightTabs') && exports.inject?.includes('slots'),
  JSON.stringify(exports.inject))

let tabDefinition = null
const slotCalls = []
const injected = []
let revealRequest = null
const ctx = {
  effect: (body) => body(),
  inject(names, callback) {
    injected.push(...names)
    callback({
      remote: {
        session: {
          async openWorkspacePath(request) { revealRequest = request; return { ok: true } },
        },
        directoryPicker: { async pick() { return 'F:/picked/folder' } },
      },
    })
    return () => {}
  },
  sidebarRightTabs: {
    register(definition) {
      tabDefinition = definition
      return () => {}
    },
  },
  slots: {
    inject(key, callback) {
      slotCalls.push(key)
      callback()
      return () => {}
    },
    register(options) {
      // panellist 行用 id 标识，右栏正文用 key，两者都记上才好断言
      slotCalls.push(`${options.name}#${options.id ?? options.key ?? ''}`)
      return () => {}
    },
  },
}

exports.apply(ctx)

check('注册了独立的记忆工作台 tab 类型', tabDefinition?.kind === 'memory-workbench', JSON.stringify(tabDefinition))
check('tab 类型带 guide 入口（右栏引导页可见）', typeof tabDefinition?.guide?.title === 'function' && tabDefinition.guide.title() !== '', String(tabDefinition?.guide?.title?.()))
check('注册了 sidebar.right.pane.tab 正文', slotCalls.includes('sidebar.right.pane.tab'), slotCalls.join(' | '))
check('正文 slot 用包名做 key',
  slotCalls.some((call) => call === 'sidebar.right.pane.tab#@songwwwwwwwww/dsh-memory-workbench'),
  slotCalls.join(' | '))
check('面板组件已导出（可被宿主渲染）',
  typeof exports.KbPanel === 'function' && typeof exports.KbPage === 'function' && typeof exports.KbIcon === 'function')
check('左栏 panellist 行已注册（记忆工作台）',
  slotCalls.some((call) => call === 'sidebar.panellist#@songwwwwwwwww/dsh-memory-workbench/panel'),
  slotCalls.join(' | '))
check('主区整页已注册', slotCalls.some((call) => call === 'main#@songwwwwwwwww/dsh-memory-workbench/panel'), slotCalls.join(' | '))
check('注册顺序：先左栏入口、再右栏 (用户最先看到的是左栏)', (() => {
  const panellist = slotCalls.findIndex((call) => call.startsWith('sidebar.panellist#'))
  const right = slotCalls.findIndex((call) => call.startsWith('sidebar.right.pane.tab#'))
  return panellist >= 0 && right >= 0 && panellist < right
})(), slotCalls.join(' | '))

const source = await readFile(new URL('../client/index.js', import.meta.url), 'utf8')
check('未打包 bundler 私货（无 require 第三方库）', !/require\(['"](?!react['"]|react-dom['"])/.test(source))
check('API 前缀与 host 路由一致', source.includes('/@songwwwwwwwww/dsh-memory-workbench/api'))
// 引用名只允许出现在注释里（说明「改文件」这条路），不能有绑定到它的输入框
check('UI 没有引用名输入框（只能改文件）',
  !/draft\.(embedding|rerank)ApiKeyEnv/.test(source) && !/引用名/.test(source.split('function Settings')[1] || ''))
check('有「列出模型」按钮与 rerank 独立密钥输入', source.includes('列出模型') && source.includes('rerankApiKey'))
check('有自动审批开关', source.includes('自动审批') && source.includes('autoApproveMinConfidence'))
check('有提示词注入开关与追加输入', source.includes('提示词注入') && source.includes('追加一句') && source.includes('promptAppend'))
check('页面分为基础设置与详细设置', source.includes("'基础设置'") && source.includes("'详细设置'"))
check('详细设置有分组、参数注释与默认值提示',
  source.includes('切片与召回') && source.includes('自动化') && source.includes("' 默认 '"))
check('极简排版要素：版本号 / 开关 / 恢复默认 / toast',
  source.includes("'v' + (state.version") && source.includes('kbx-switch') && source.includes('恢复默认') && source.includes('kbx-toast'))
check('库列表有跳转按钮、目录有选择器', source.includes("'跳转'") && source.includes('选择…'))
check('导出 pickFolder / revealPath', typeof exports.pickFolder === 'function' && typeof exports.revealPath === 'function')
check('声明了 remote 三件套 inject（否则点 ctx.remote 会抛错）',
  injected.includes('remote') && injected.includes('remote.session') && injected.includes('remote.directoryPicker'),
  injected.join(', '))
check('不直接点未声明的 ctx.remote', !/runtime\.ctx\.remote/.test(source))
check('用官方 reveal 通道而非自己 spawn', source.includes('openWorkspacePath') && /action: 'reveal'/.test(source))

const picked = await exports.pickFolder()
check('pickFolder 走 directoryPicker.pick()', picked === 'F:/picked/folder', String(picked))
const revealed = await exports.revealPath('D:/example/knowledge-base')
check('revealPath 走 openWorkspacePath + action=reveal',
  revealed === true && revealRequest?.path === 'D:/example/knowledge-base' && revealRequest?.action === 'reveal',
  JSON.stringify(revealRequest))

const failed = results.filter((item) => !item.ok)
console.log(`\n${results.length - failed.length}/${results.length} passed`)
if (failed.length > 0) {
  console.error(`failed: ${failed.map((item) => item.name).join(' | ')}`)
  process.exit(1)
}
