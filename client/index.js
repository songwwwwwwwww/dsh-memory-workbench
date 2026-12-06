/**
 * 知识库客户端。整页默认检索，右栏用于快速查库和审核。
 *
 * 打包格式：window.__ModuleLoader__.load({ id, factory })；react 由宿主注入。
 */
window.__ModuleLoader__.load({
  id: '@songwwwwwwwww/dsh-memory-workbench',
  factory: (require) => {
    var module = { exports: {} }
    var exports = module.exports
    Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' })

    const React = require('react')
    const h = React.createElement
    const ID = '@songwwwwwwwww/dsh-memory-workbench'
    const PANEL_ID = '@songwwwwwwwww/dsh-memory-workbench/panel'
    const API = '/@songwwwwwwwww/dsh-memory-workbench/api'
    const STYLE_ID = 'dsh-memory-workbench-panel-style'
    const ACCENT = '#4f9cf9'

    /** apply() 里解析好的宿主能力引用（必须经 ctx.inject 声明后获取） */
    let runtime = { session: null, picker: null }

    const CSS = `
.kbx-scope { --kbx-line: color-mix(in srgb, currentColor 16%, transparent);
  --kbx-line-soft: color-mix(in srgb, currentColor 8%, transparent);
  --kbx-muted: color-mix(in srgb, currentColor 68%, transparent);
  --kbx-soft: color-mix(in srgb, currentColor 5%, transparent);
  font-size: 13px; line-height: 1.5; color: inherit; }
.kbx-page { box-sizing: border-box; height: 100%; overflow: auto; padding: clamp(18px, 4vw, 42px) clamp(12px, 4vw, 42px) 60px; }
.kbx-sheet { max-width: 980px; margin: auto; min-width: 0; container-type: inline-size; }
.kbx-stack { display: grid; gap: 16px; }
.kbx-card { min-width: 0; border: 1px solid var(--kbx-line); border-radius: 12px; padding: clamp(12px, 3vw, 22px); }
.kbx-rail { box-sizing: border-box; padding: 14px 12px; height: 100%; overflow: auto; }
.kbx-rail .kbx-card { padding: 12px; border-radius: 9px; }

/* head */
.kbx-head { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 10px; }
.kbx-title { display: flex; align-items: center; min-width: 0; gap: 10px; }
.kbx-title > svg { flex: none; }
.kbx-h1 { font-size: 25px; font-weight: 650; letter-spacing: -.025em; line-height: 1.2; margin: 0; }
.kbx-rail .kbx-h1 { font-size: 17px; }
.kbx-ver { font-size: 11px; color: var(--kbx-muted); font-variant-numeric: tabular-nums; }
.kbx-nav { display: flex; flex-wrap: wrap; gap: 6px; padding: 5px; border: 1px solid var(--kbx-line-soft); border-radius: 10px; background: var(--kbx-soft); }
.kbx-nav .kbx-btn { display: flex; align-items: center; gap: 7px; min-height: 34px; border-color: transparent; }
.kbx-nav .kbx-btn[aria-pressed=true] { color: inherit; border-color: var(--kbx-line); background: color-mix(in srgb, currentColor 8%, transparent); font-weight: 650; }
.kbx-count { font-size: 11px; font-variant-numeric: tabular-nums; color: var(--kbx-muted); }
.kbx-section-head { display: flex; gap: 8px 14px; justify-content: space-between; align-items: center; flex-wrap: wrap; }
.kbx-section-head .kbx-h2 { margin: 0; }
.kbx-actions { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; }
.kbx-search-form { display: grid; gap: 10px; }
.kbx-search-entry { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 8px; }
.kbx-search-entry .kbx-in, .kbx-search-entry .kbx-btn { height: 42px; }
.kbx-filter-row { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
.kbx-filter { display: inline-flex; align-items: center; flex: 0 1 auto; max-width: 100%; min-width: 0; gap: 6px; }
.kbx-filter .kbx-in { width: auto; max-width: min(100%, 240px); min-width: 0; height: 32px; }
.kbx-feedback { margin: 12px 0 0; }
.kbx-report { white-space: pre-wrap; overflow-wrap: anywhere; font: inherit; }
.kbx-body { white-space: pre-wrap; overflow-wrap: anywhere; }
.kbx-record { min-width: 0; overflow-wrap: anywhere; }
.kbx-confirm { margin-top: 8px; padding: 8px; background: var(--kbx-soft); border-radius: 7px; }
.kbx-model-group { margin: 16px 0; padding: 12px; border: 1px solid var(--kbx-line-soft); border-radius: 9px; }
.kbx-model-group > legend { padding: 0 5px; font-weight: 650; }
.kbx-model-group .kbx-result { margin: 6px 0 0; }

/* section titles */
.kbx-h2 { font-size: 14px; font-weight: 650;
  margin: 0 0 8px; display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.kbx-grp { font-size: 12px; font-weight: 500; color: var(--kbx-muted); margin: 16px 0 2px; }

/* rows */
.kbx-row2 { display: grid; grid-template-columns: 108px minmax(0, 1fr); gap: 2px 18px; align-items: start; padding: 6px 0; }
.kbx-row2 > div { min-width: 0; }
.kbx-k { font-size: 13px; color: var(--kbx-muted); line-height: 34px; }
.kbx-hint { font-size: 11.5px; color: var(--kbx-muted); margin: 6px 0 0; line-height: 1.55; }

/* fields */
.kbx-in { height: 34px; width: 100%; box-sizing: border-box; padding: 0 11px; font: inherit; font-size: 13px;
  color: inherit; background: transparent; border: 1px solid var(--kbx-line); border-radius: 8px; outline: none;
  transition: border-color .15s, box-shadow .15s; }
.kbx-in::placeholder { color: var(--kbx-muted); opacity: .75; }
.kbx-in:focus { border-color: color-mix(in srgb, currentColor 40%, transparent); box-shadow: 0 0 0 3px color-mix(in srgb, currentColor 8%, transparent); }
.kbx-in.kbx-num { width: 124px; font-variant-numeric: tabular-nums; }
.kbx-in.kbx-area { height: 78px; padding: 9px 11px; line-height: 1.55; resize: vertical; font-family: inherit; }
select.kbx-in { appearance: none; padding-right: 30px;
  background-image: url("data:image/svg+xml;charset=utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12'%3E%3Cpath d='M3 5l3 3 3-3' fill='none' stroke='%23888' stroke-width='1.4' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E");
  background-repeat: no-repeat; background-position: right 11px center; }
.kbx-fieldrow { display: flex; gap: 8px; align-items: center; }
.kbx-fieldrow .kbx-in { flex: 1; min-width: 120px; }

/* buttons */
.kbx-btn { height: 34px; padding: 0 13px; font: inherit; font-size: 13px; color: inherit; background: transparent;
  border: 1px solid var(--kbx-line); border-radius: 8px; cursor: pointer; white-space: nowrap;
  transition: background .15s, border-color .15s, opacity .15s; }
.kbx-btn:hover { background: var(--kbx-soft); }
.kbx-btn:focus-visible, .kbx-details > summary:focus-visible, .kbx-switch input:focus-visible + i { outline: 2px solid ${ACCENT}; outline-offset: 3px; }
.kbx-btn[disabled] { opacity: .45; cursor: default; }
.kbx-btn.kbx-primary { border-color: #2365ba; color: #fff; background: #2365ba; font-weight: 600; }
.kbx-btn.kbx-primary:hover:not([disabled]) { background: #1c56a0; }
.kbx-btn.kbx-ghost { border-color: transparent; color: var(--kbx-muted); }
.kbx-btn.kbx-ghost:hover { color: inherit; }
.kbx-btn.kbx-sm { height: 26px; padding: 0 9px; font-size: 11.5px; border-radius: 6px; }

/* switch */
.kbx-switch { display: inline-flex; align-items: center; gap: 8px; height: 34px; cursor: pointer; }
.kbx-switch input { position: absolute; opacity: 0; pointer-events: none; }
.kbx-switch i { width: 34px; height: 20px; border-radius: 999px; background: var(--kbx-line); position: relative;
  transition: background .16s; flex: none; display: block; }
.kbx-switch i::after { content: ""; position: absolute; top: 2px; left: 2px; width: 16px; height: 16px; border-radius: 50%;
  background: #fff; box-shadow: 0 1px 2px rgba(0,0,0,.28); transition: transform .16s; }
.kbx-switch input:checked + i { background: ${ACCENT}; }
.kbx-switch input:checked + i::after { transform: translateX(14px); }
.kbx-switch-label { font-size: 11.5px; color: var(--kbx-muted); }

/* details */
.kbx-details { border-top: 1px solid var(--kbx-line); margin-top: 22px; padding-top: 18px; }
.kbx-details > summary { display: flex; align-items: center; gap: 8px; cursor: pointer; list-style: none; padding: 0; }
.kbx-details > summary::-webkit-details-marker { display: none; }
.kbx-chev { width: 13px; height: 13px; color: var(--kbx-muted); flex: none; transition: transform .18s; }
.kbx-details[open] .kbx-chev { transform: rotate(90deg); }
.kbx-details[open] > summary { margin-bottom: 8px; }
.kbx-note { font-size: 11.5px; color: var(--kbx-muted); margin: 4px 0 0; line-height: 1.55; }

/* footer */
.kbx-foot { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 10px;
  border-top: 1px solid var(--kbx-line); margin-top: 22px; padding-top: 16px; }
.kbx-foot-right { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin-left: auto; }
.kbx-result { font-size: 11.5px; color: var(--kbx-muted); overflow-wrap: anywhere; }

/* toast */
.kbx-toast { position: fixed; left: 50%; bottom: 28px; transform: translate(-50%, 8px); opacity: 0;
  pointer-events: none; background: color-mix(in srgb, currentColor 12%, transparent); color: inherit;
  border: 1px solid var(--kbx-line); backdrop-filter: blur(6px);
  font-size: 12.5px; padding: 8px 16px; border-radius: 999px; z-index: 9999; transition: opacity .2s, transform .2s; max-width: 70vw; }
.kbx-toast.kbx-on { opacity: 1; transform: translate(-50%, 0); }

/* lists */
.kbx-list { margin-top: 6px; }
.kbx-item { padding: 12px 0; border-top: 1px solid var(--kbx-line-soft); }
.kbx-item:first-child { border-top: none; }
.kbx-item-head { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; justify-content: space-between; }
.kbx-item-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; min-width: 0; }
.kbx-item-body { font-size: 12.5px; margin-top: 3px; overflow-wrap: anywhere; }
.kbx-clamp { display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
.kbx-dim { color: var(--kbx-muted); font-size: 11.5px; }
.kbx-chip { font-size: 10.5px; color: var(--kbx-muted); border: 1px solid var(--kbx-line); border-radius: 999px; padding: 0 6px; }
.kbx-empty { font-size: 12px; color: var(--kbx-muted); padding: 10px 0; }
.kbx-err { border: 1px solid color-mix(in srgb, #e5534b 55%, transparent); border-radius: 8px; padding: 8px 11px; font-size: 12px; }
.kbx-warn { border: 1px solid color-mix(in srgb, #d9a03f 55%, transparent); border-radius: 8px; padding: 11px 13px; font-size: 12.5px; }
@container (max-width: 560px) {
  .kbx-row2 { grid-template-columns: 1fr; gap: 4px; }
  .kbx-k { line-height: 1.4; }
  .kbx-fieldrow { flex-wrap: wrap; }
}
@media (prefers-reduced-motion: reduce) {
  .kbx-scope *, .kbx-scope *::after { transition: none; }
}
`

    function injectStyles() {
      if (typeof document === 'undefined') return
      const previous = document.getElementById(STYLE_ID)
      const el = previous || document.createElement('style')
      el.id = STYLE_ID
      el.textContent = CSS
      if (!previous) document.head.appendChild(el)
    }

    function noteError(where, error) {
      try {
        const bucket = (window.__dshMemoryWorkbenchErrors = window.__dshMemoryWorkbenchErrors || [])
        bucket.push({ at: Date.now(), where, message: error && error.message ? error.message : String(error) })
      } catch {}
    }

    function guard(where, body) {
      try {
        return body()
      } catch (error) {
        noteError(where, error)
        return undefined
      }
    }

    async function pickFolder() {
      const picker = runtime.picker
      if (!picker || typeof picker.pick !== 'function') {
        throw new Error('目录选择不可用：宿主没有提供 remote.directoryPicker')
      }
      const picked = await picker.pick()
      return typeof picked === 'string' ? picked : null
    }

    async function revealPath(target) {
      const session = runtime.session
      if (!session || typeof session.openWorkspacePath !== 'function') {
        throw new Error('「在文件管理器中显示」不可用：宿主没有提供 remote.session.openWorkspacePath')
      }
      const outcome = await session.openWorkspacePath({ path: target, action: 'reveal' })
      if (!outcome || outcome.ok !== true) throw new Error('宿主拒绝了打开请求（路径可能不存在）')
      return true
    }

    async function api(path, init) {
      const response = await fetch(API + path, Object.assign({
        headers: { 'content-type': 'application/json' },
        cache: 'no-store',
      }, init || {}))
      const text = await response.text()
      let payload
      try {
        payload = JSON.parse(text)
      } catch (error) {
        const hint = text.trim() === '' ? '（空响应体，通常是路由未注册）' : text.slice(0, 180)
        throw new Error('面板 API 返回非 JSON（HTTP ' + response.status + '）：' + hint)
      }
      if (payload && payload.ok === false) {
        const message = payload.message || '面板 API 失败'
        if (/未知动作/.test(message)) throw new Error('宿主里的插件还是旧版本：重启一次 DSH 再试。原始：' + message)
        throw new Error(message)
      }
      return payload
    }

    function fmtTime(ts) {
      const d = new Date(ts)
      const p = (n) => String(n).padStart(2, '0')
      return p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes())
    }

    function useKb() {
      const [state, setState] = React.useState(null)
      const [error, setError] = React.useState('')
      const [busy, setBusy] = React.useState(false)
      const [loading, setLoading] = React.useState(false)
      const [toast, setToast] = React.useState('')
      const view = React.useRef({ kb: '', request: 0 })

      const load = React.useCallback(async (requestedKb) => {
        const kb = typeof requestedKb === 'string' ? requestedKb : view.current.kb
        const request = ++view.current.request
        setLoading(true)
        try {
          const payload = await api('/state' + (kb ? '?kb=' + encodeURIComponent(kb) : ''))
          if (request !== view.current.request) return
          view.current.kb = kb
          setState(payload)
          setError('')
        } catch (e) {
          if (request === view.current.request) setError(e && e.message ? e.message : String(e))
        } finally {
          if (request === view.current.request) setLoading(false)
        }
      }, [])

      React.useEffect(() => { load() }, [load])

      // toast 2 秒后自动消失
      React.useEffect(() => {
        if (toast === '') return undefined
        const timer = setTimeout(() => setToast(''), 2200)
        return () => clearTimeout(timer)
      }, [toast])

      const act = React.useCallback(async (route, body) => {
        setBusy(true)
        setToast('')
        try {
          const kb = view.current.kb
          const routeWithScope = route + (kb ? '?kb=' + encodeURIComponent(kb) : '')
          const payload = await api(routeWithScope, { method: 'POST', body: JSON.stringify(body || {}) })
          if (payload.state) setState(payload.state)
          setToast(payload.message || '完成')
          setError('')
          return payload
        } catch (e) {
          setError(e && e.message ? e.message : String(e))
          return null
        } finally {
          setBusy(false)
        }
      }, [])

      return { state, error, busy, loading, toast, setToast, load, act }
    }

    // ── 排版零件 ─────────────────────────────────────────────

    function Row(props) {
      return h('div', { className: 'kbx-row2' },
        h('label', { className: 'kbx-k' }, props.label),
        h('div', null, props.children, props.hint ? h('p', { className: 'kbx-hint' }, props.hint) : null),
      )
    }

    function Group(props) {
      return h('h3', { className: 'kbx-grp' }, props.title)
    }

    function Switch(props) {
      return h('label', { className: 'kbx-switch' },
        h('input', { type: 'checkbox', checked: props.checked, onChange: (e) => props.onChange(e.target.checked) }),
        h('i', null),
        h('span', { className: 'kbx-switch-label' }, props.checked ? (props.onLabel || '开') : (props.offLabel || '关')),
      )
    }

    function Input(props) {
      const common = {
        className: 'kbx-in' + (props.num ? ' kbx-num' : ''),
        value: props.value,
        onChange: (e) => props.onChange(e.target.value),
        placeholder: props.placeholder || '',
        spellCheck: false,
        autoComplete: 'off',
        'aria-label': props.label,
      }
      if (props.kind === 'password') return h('input', Object.assign({}, common, { type: 'password' }))
      if (props.kind === 'number') return h('input', Object.assign({}, common, { type: 'number', step: props.step }))
      if (props.kind === 'select') {
        return h('select', common, (props.options || []).map((o) => h('option', { key: o, value: o }, o)))
      }
      if (props.kind === 'area') {
        return h('textarea', Object.assign({}, common, { className: 'kbx-in kbx-area', rows: props.rows || 5 }))
      }
      return h('input', Object.assign({}, common, { type: 'text' }))
    }

    // ── 设置 ─────────────────────────────────────────────────

    const PARAM_GROUPS = [
      {
        title: '切片与召回',
        params: [
          { key: 'chunkSize', label: '切片大小', hint: '长文档导入时每块的目标长度，越小召回越细。' },
          { key: 'chunkOverlap', label: '切片重叠', hint: '相邻块保留的上下文，避免边界断句。' },
          { key: 'embeddingBatchSize', label: '向量批量', hint: '单次请求的文本条数，多数网关上限为 10。' },
          { key: 'rerankTopN', label: '精排保留', hint: '精排结果的条数上限，同时受查询返回条数限制。' },
          { key: 'maxAnswerTokens', label: '作答上限', hint: 'kb_ask 单次生成的最大 token 数。' },
        ],
      },
      {
        title: '自动化',
        params: [
          { key: 'autoRefine', label: '自动提炼', kind: 'switch', hint: '轮次结束时自动抽取原子结论。' },
          { key: 'minTurnChars', label: '提炼最小字数', hint: '本轮对话短于该字数则跳过提炼。' },
          { key: 'maxNotesPerTurn', label: '单轮最多条目', hint: '一轮最多提炼出的结论条数（1-5）。' },
          { key: 'autoApprove', label: '自动审批', kind: 'switch', hint: '只对用户明确要求记住、且达到置信度阈值的原句自动发布。' },
          { key: 'autoApproveMinConfidence', label: '审批阈值', step: 0.05, hint: '0 到 1，仅自动审批开启时生效。' },
        ],
      },
      {
        title: '提示词',
        params: [
          { key: 'promptInjection', label: '提示词注入', kind: 'switch', hint: '主动提醒 agent 先用 kb_search。' },
          { key: 'promptText', label: '整段替换', kind: 'area', hint: '留空则使用内置的 Read / Write / Guard 模板。' },
          { key: 'promptAppend', label: '追加一句', hint: '拼在提示词末尾，写团队约定。' },
        ],
      },
      {
        title: '其它',
        params: [
          { key: 'timeoutMs', label: '请求超时', hint: '单位毫秒，网关较慢时调大。' },
        ],
      },
    ]

    function Settings(props) {
      const state = props.state
      const initial = state.config || {}
      const defaults = state.defaults || {}
      const text = (value) => (value === undefined || value === null ? '' : String(value))
      const [draft, setDraft] = React.useState(() => ({
        storageRoot: initial.storageRoot || '',
        embeddingBaseURL: initial.embeddingBaseURL || '',
        embeddingModel: initial.embeddingModel || '',
        rerankBaseURL: initial.rerankBaseURL || '',
        rerankModel: initial.rerankModel || '',
        rerankProtocol: initial.rerankProtocol || 'dashscope',
        generationProvider: initial.generationProvider || '',
        generationModel: initial.generationModel || '',
        autoRefine: initial.autoRefine !== false,
        promptInjection: initial.promptInjection !== false,
        promptText: initial.promptText || '',
        promptAppend: initial.promptAppend || '',
        autoApprove: initial.autoApprove === true,
        autoApproveMinConfidence: text(initial.autoApproveMinConfidence ?? 0.7),
        chunkSize: text(initial.chunkSize),
        chunkOverlap: text(initial.chunkOverlap),
        embeddingBatchSize: text(initial.embeddingBatchSize),
        rerankTopN: text(initial.rerankTopN),
        maxAnswerTokens: text(initial.maxAnswerTokens),
        minTurnChars: text(initial.minTurnChars),
        maxNotesPerTurn: text(initial.maxNotesPerTurn),
        timeoutMs: text(initial.timeoutMs),
      }))
      const [embedKey, setEmbedKey] = React.useState('')
      const [rerankKey, setRerankKey] = React.useState('')
      const [rerankEnabled, setRerankEnabled] = React.useState(Boolean(initial.rerankBaseURL))
      const [customGeneration, setCustomGeneration] = React.useState(Boolean(initial.generationProvider || initial.generationModel))
      const [busyLocal, setBusyLocal] = React.useState(false)
      const [pendingModelAction, setPendingModelAction] = React.useState('')
      const [result, setResult] = React.useState('')
      const [modelStatus, setModelStatus] = React.useState({})
      const [candidates, setCandidates] = React.useState({})
      const [catalog, setCatalog] = React.useState({ providers: [], fallback: null })
      const askedForCatalog = React.useRef(false)

      const set = (key) => (value) => setDraft((prev) => Object.assign({}, prev, { [key]: value }))
      const showModelStatus = (target, message) => setModelStatus((prev) => ({ ...prev, [target]: message }))
      const changeConnection = (target, setter, value) => {
        setter(value)
        setCandidates((prev) => ({ ...prev, [target]: [] }))
        showModelStatus(target, '')
      }
      const generationDraft = () => ({
        generationProvider: customGeneration ? draft.generationProvider : '',
        generationModel: customGeneration ? draft.generationModel : '',
      })
      const probeOptions = (target) => {
        if (target === 'embedding') return { target, key: embedKey, draft: {
          embeddingBaseURL: draft.embeddingBaseURL, embeddingModel: draft.embeddingModel,
        } }
        if (target === 'rerank') return { target, key: rerankKey, draft: {
          rerankBaseURL: draft.rerankBaseURL, rerankModel: draft.rerankModel, rerankProtocol: draft.rerankProtocol,
        } }
        return { target, draft: generationDraft() }
      }

      const save = async () => {
        if (rerankEnabled && (!draft.rerankBaseURL.trim() || !draft.rerankModel.trim())) {
          setResult('启用重排时请填写服务地址和模型。')
          return
        }
        if (customGeneration && (!draft.generationProvider.trim() || !draft.generationModel.trim())) {
          setResult('请选择生成提供方和模型，也可以改为跟随 DSH。')
          return
        }
        setBusyLocal(true)
        setResult('')
        const payload = await props.onSave({
          config: {
            storageRoot: draft.storageRoot,
            embeddingBaseURL: draft.embeddingBaseURL,
            embeddingModel: draft.embeddingModel,
            rerankBaseURL: rerankEnabled ? draft.rerankBaseURL : '',
            rerankModel: rerankEnabled ? draft.rerankModel : '',
            rerankProtocol: draft.rerankProtocol,
            ...generationDraft(),
            autoRefine: draft.autoRefine,
            promptInjection: draft.promptInjection,
            promptText: draft.promptText,
            promptAppend: draft.promptAppend,
            autoApprove: draft.autoApprove,
            autoApproveMinConfidence: Number(draft.autoApproveMinConfidence),
            chunkSize: Number(draft.chunkSize),
            chunkOverlap: Number(draft.chunkOverlap),
            embeddingBatchSize: Number(draft.embeddingBatchSize),
            rerankTopN: Number(draft.rerankTopN),
            maxAnswerTokens: Number(draft.maxAnswerTokens),
            minTurnChars: Number(draft.minTurnChars),
            maxNotesPerTurn: Number(draft.maxNotesPerTurn),
            timeoutMs: Number(draft.timeoutMs),
          },
          apiKey: embedKey,
          rerankApiKey: rerankEnabled ? rerankKey : '',
        })
        if (payload?.ok) {
          setEmbedKey('')
          if (rerankEnabled) setRerankKey('')
          setResult(payload.message)
        }
        setBusyLocal(false)
      }

      const test = async (target) => {
        setPendingModelAction(target)
        showModelStatus(target, '测试中…')
        try {
          const payload = await props.onTest(probeOptions(target))
          showModelStatus(target, payload.message)
        } catch (error) {
          showModelStatus(target, error.message || String(error))
        } finally {
          setPendingModelAction('')
        }
      }

      const fetchModels = async (target, provider) => {
        setPendingModelAction(target)
        showModelStatus(target, '正在读取模型列表…')
        setCandidates((prev) => ({ ...prev, [target]: [] }))
        try {
          const payload = await props.onModels({ ...probeOptions(target), provider })
          setCandidates((prev) => ({ ...prev, [target]: payload.models || [] }))
          if (target === 'generation') setCatalog({ providers: payload.providers || [], fallback: payload.fallback })
          showModelStatus(target, payload.message)
        } catch (error) {
          showModelStatus(target, error.message || String(error))
        } finally {
          setPendingModelAction('')
        }
      }

      React.useEffect(() => {
        if (!props.active || askedForCatalog.current) return
        askedForCatalog.current = true
        props.onModels({ target: 'generation' }).then((payload) => {
          setCatalog({ providers: payload.providers || [], fallback: payload.fallback })
        }).catch(() => {})
      }, [props.active, props.onModels])

      const changeProvider = (provider, list = false) => {
        setDraft((prev) => ({ ...prev, generationProvider: provider, generationModel: '' }))
        setCandidates((prev) => ({ ...prev, generation: [] }))
        showModelStatus('generation', '')
        if (provider && list) void fetchModels('generation', provider)
      }

      const actionsBusy = busyLocal || Boolean(pendingModelAction)
      const modelRow = (target, field, label, placeholder, enabled = true) => h(Row, { label: '模型' },
        h('div', { className: 'kbx-fieldrow' },
          h(Input, { label, value: draft[field], onChange: set(field), placeholder }),
          h('button', { className: 'kbx-btn kbx-sm', disabled: actionsBusy || !enabled,
            'aria-label': '列出' + label, onClick: () => fetchModels(target, target === 'generation' ? draft.generationProvider : undefined),
          }, '列出模型'),
        ),
        (candidates[target] || []).length ? h('select', { className: 'kbx-in kbx-feedback', value: '',
          'aria-label': label + '候选', onChange: (event) => set(field)(event.target.value),
        }, h('option', { value: '', disabled: true }, '从候选列表选择'),
        candidates[target].map((id) => h('option', { key: id, value: id }, id))) : null,
      )
      const modelActions = (target, label, canTest) => h('div', { className: 'kbx-section-head kbx-feedback' },
        h('button', { className: 'kbx-btn kbx-sm', disabled: actionsBusy || !canTest,
          'aria-label': '测试' + label + '连接', onClick: () => test(target),
        }, '测试连接'),
        modelStatus[target] ? h('p', { className: 'kbx-result', role: 'status' }, modelStatus[target]) : null,
      )

      const chooseFolder = async () => {
        try {
          const picked = await pickFolder()
          if (picked) setDraft((prev) => Object.assign({}, prev, { storageRoot: picked }))
        } catch (error) {
          setResult(error.message || String(error))
        }
      }

      const openFolder = async (target) => {
        try {
          await revealPath(target || draft.storageRoot)
        } catch (error) {
          setResult(error.message || String(error))
        }
      }

      const reset = () => {
        setDraft((prev) => Object.assign({}, prev, {
          autoRefine: true,
          autoApprove: false,
          promptInjection: true,
          promptText: '',
          promptAppend: '',
          chunkSize: text(defaults.chunkSize),
          chunkOverlap: text(defaults.chunkOverlap),
          embeddingBatchSize: text(defaults.embeddingBatchSize),
          rerankTopN: text(defaults.rerankTopN),
          maxAnswerTokens: text(defaults.maxAnswerTokens),
          minTurnChars: text(defaults.minTurnChars),
          maxNotesPerTurn: text(defaults.maxNotesPerTurn),
          timeoutMs: text(defaults.timeoutMs),
          autoApproveMinConfidence: text(defaults.autoApproveMinConfidence ?? 0.7),
        }))
        props.onToast('已恢复默认值（还需点保存才会生效）')
      }

      const paramRow = (param) => {
        const value = draft[param.key]
        if (param.kind === 'switch') {
          return h(Row, { key: param.key, label: param.label, hint: param.hint },
            h(Switch, { checked: value === true, onChange: set(param.key) }))
        }
        if (param.kind === 'area') {
          return h(Row, { key: param.key, label: param.label, hint: param.hint },
            h(Input, { kind: 'area', value, onChange: set(param.key) }))
        }
        return h(Row, { key: param.key, label: param.label, hint: param.hint },
          h(Input, {
            kind: 'number',
            num: true,
            step: param.step,
            value,
            onChange: set(param.key),
          }))
      }

      const embedHint = initial.embeddingKeyConfigured ? '已保存 · 留空不变' : '未配置 · 粘贴后保存'
      const rerankHint = initial.rerankKeyConfigured ? '已保存 · 留空不变' : '独立密钥 · 不用可留空'

      return h(React.Fragment, null,
        // ── 基础设置 ──
        h('h2', { className: 'kbx-h2' }, '基础设置'),

        h(Row, { label: '库根目录', hint: '每个库是它下面的子目录；「选择…」调系统目录选择器' },
          h('div', { className: 'kbx-fieldrow' },
            h(Input, { value: draft.storageRoot, onChange: set('storageRoot') }),
            h('button', { className: 'kbx-btn', onClick: chooseFolder }, '选择…'),
            h('button', { className: 'kbx-btn', onClick: () => openFolder(draft.storageRoot) }, '打开'),
          ),
        ),

        h('fieldset', { className: 'kbx-model-group', disabled: actionsBusy },
          h('legend', null, '向量模型'),
          h(Row, { label: '服务地址' }, h(Input, { label: '向量服务地址',
            value: draft.embeddingBaseURL, onChange: (value) => changeConnection('embedding', set('embeddingBaseURL'), value),
            placeholder: 'https://…/compatible-mode/v1' })),
          h(Row, { label: '密钥' }, h(Input, { label: '向量密钥', kind: 'password', value: embedKey,
            onChange: (value) => changeConnection('embedding', setEmbedKey, value), placeholder: embedHint })),
          modelRow('embedding', 'embeddingModel', '向量模型', 'text-embedding-v4', Boolean(draft.embeddingBaseURL.trim())),
          modelActions('embedding', '向量模型', Boolean(draft.embeddingBaseURL.trim() && draft.embeddingModel.trim())),
        ),

        h('fieldset', { className: 'kbx-model-group', disabled: actionsBusy },
          h('legend', null, '重排模型'),
          h(Row, { label: '启用重排' }, h(Switch, { checked: rerankEnabled, onChange: setRerankEnabled })),
          rerankEnabled ? h(React.Fragment, null,
            !draft.rerankBaseURL ? h('button', { type: 'button', className: 'kbx-btn kbx-sm',
              onClick: () => setDraft((prev) => ({ ...prev, rerankProtocol: 'dashscope',
                rerankBaseURL: 'https://dashscope.aliyuncs.com/api/v1/services/rerank/text-rerank/text-rerank',
                rerankModel: 'gte-rerank-v2',
              })),
            }, '填入百炼示例') : null,
            h(Row, { label: '协议' }, h(Input, { label: '重排协议', kind: 'select', value: draft.rerankProtocol,
              options: ['dashscope', 'cohere'], onChange: (value) => changeConnection('rerank', set('rerankProtocol'), value) })),
            h(Row, { label: '服务地址' }, h(Input, { label: '重排服务地址',
              value: draft.rerankBaseURL, onChange: (value) => changeConnection('rerank', set('rerankBaseURL'), value),
              placeholder: '完整 rerank 端点' })),
            h(Row, { label: '密钥' }, h(Input, { label: '重排密钥', kind: 'password', value: rerankKey,
              onChange: (value) => changeConnection('rerank', setRerankKey, value), placeholder: rerankHint })),
            modelRow('rerank', 'rerankModel', '重排模型', '如 gte-rerank-v2', Boolean(draft.rerankBaseURL.trim())),
            modelActions('rerank', '重排模型', Boolean(draft.rerankBaseURL.trim() && draft.rerankModel.trim())),
          ) : null,
        ),

        h('fieldset', { className: 'kbx-model-group', disabled: actionsBusy },
          h('legend', null, '生成模型'),
          h(Row, { label: '选择方式' },
            h('select', { className: 'kbx-in', 'aria-label': '生成模型选择方式', value: customGeneration ? 'custom' : 'default',
              onChange: (event) => { setCustomGeneration(event.target.value === 'custom'); showModelStatus('generation', '') },
            }, h('option', { value: 'default' }, '跟随 DSH 默认模型'),
            h('option', { value: 'custom' }, '指定提供方和模型')),
          ),
          customGeneration ? h(React.Fragment, null,
            h(Row, { label: '提供方' },
              catalog.providers.length ? h('select', { className: 'kbx-in', value: catalog.providers.some((item) => item.id === draft.generationProvider) ? draft.generationProvider : '',
                'aria-label': '选择生成提供方', onChange: (event) => changeProvider(event.target.value, true),
              }, h('option', { value: '', disabled: true }, '选择 DSH 提供方'),
              catalog.providers.map((item) => h('option', { key: item.id, value: item.id }, item.name))) : null,
              h(Input, { label: '生成提供方 ID', value: draft.generationProvider, onChange: changeProvider, placeholder: '手动输入提供方 ID' }),
            ),
            modelRow('generation', 'generationModel', '生成模型', '模型 ID', Boolean(draft.generationProvider.trim())),
          ) : catalog.fallback ? h('p', { className: 'kbx-note' }, '当前默认：' + catalog.fallback.provider + ' / ' + catalog.fallback.model) : null,
          modelActions('generation', '生成模型', !customGeneration || Boolean(draft.generationProvider.trim() && draft.generationModel.trim())),
        ),

        // ── 详细设置 ──
        h('details', { className: 'kbx-details' },
          h('summary', null,
            h('svg', { className: 'kbx-chev', viewBox: '0 0 16 16', 'aria-hidden': true },
              h('path', { d: 'M6 4l4 4-4 4', fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round' })),
            h('span', { className: 'kbx-h2', style: { margin: 0 } }, '详细设置'),
          ),
          PARAM_GROUPS.map((group) => h(React.Fragment, { key: group.title },
            h(Group, { title: group.title }),
            group.params.map((param) => paramRow(Object.assign({}, param, {
              hint: param.hint + (defaults[param.key] === undefined || param.kind === 'switch' || param.kind === 'area' ? '' : ' 默认 ' + defaults[param.key] + '。'),
            }))),
          )),
        ),

        // ── footer ──
        h('div', { className: 'kbx-foot' },
          h('div', { className: 'kbx-result', role: 'status' }, result),
          h('div', { className: 'kbx-foot-right' },
            h('button', { className: 'kbx-btn kbx-ghost', disabled: actionsBusy, onClick: reset }, '恢复默认'),
            h('button', { className: 'kbx-btn kbx-primary', disabled: actionsBusy, onClick: save }, busyLocal ? '处理中…' : '保存'),
          ),
        ),
      )
    }

    // ── 检索自测 ─────────────────────────────────────────────

    const KIND_LABELS = { note: '笔记', decision: '决策', warning: '踩坑', idea: '想法', fact: '事实', howto: '操作方法' }

    function EntryBody({ content }) {
      const [expanded, setExpanded] = React.useState(false)
      const [clipped, setClipped] = React.useState(false)
      const body = React.useRef(null)
      React.useEffect(() => {
        if (!body.current || expanded) return undefined
        const measure = () => {
          if (body.current && body.current.clientHeight > 0) {
            setClipped(body.current.scrollHeight > body.current.clientHeight + 1)
          }
        }
        measure()
        if (typeof ResizeObserver === 'undefined') return undefined
        const observer = new ResizeObserver(measure)
        observer.observe(body.current)
        return () => observer.disconnect()
      }, [content, expanded])
      return h(React.Fragment, null,
        h('div', { ref: body, className: 'kbx-item-body kbx-body' + (expanded ? '' : ' kbx-clamp') }, content),
        clipped || expanded ? h('button', {
          type: 'button', className: 'kbx-btn kbx-sm kbx-ghost',
          'aria-expanded': expanded, onClick: () => setExpanded(!expanded),
        }, expanded ? '收起正文' : '展开全文') : null,
      )
    }

    function LibrarySelect({ label, value, items, disabled, allLabel, onChange }) {
      return h('label', { className: 'kbx-filter' },
        h('span', { className: 'kbx-dim' }, label),
        h('select', { className: 'kbx-in', value, disabled, onChange: (event) => onChange(event.target.value) },
          allLabel ? h('option', { value: '' }, allLabel) : null,
          items.map((item) => h('option', { key: item.name, value: item.name }, item.label || item.name)),
        ))
    }

    function SearchBox({ consent, libraries, selectedKb, onSelect, searchInput }) {
      const [q, setQ] = React.useState('')
      const [mode, setMode] = React.useState(consent ? 'semantic' : 'exact')
      const [res, setRes] = React.useState(null)
      const [busy, setBusy] = React.useState(false)
      const exact = !consent || mode === 'exact'
      const available = libraries.filter((item) => item.notes > 0)
      const scope = available.some((item) => item.name === selectedKb) ? selectedKb : ''
      const kbs = scope ? [scope] : available.map((item) => item.name)
      const run = async (event) => {
        event.preventDefault()
        if (busy || q.trim() === '') return
        setBusy(true)
        setRes(null)
        try {
          const payload = await api('/search', { method: 'POST', body: JSON.stringify({ query: q.trim(), exact, kbs }) })
          setRes({ ...payload, exact, scope })
        } catch (error) {
          setRes({ ok: false, exact, scope, message: error && error.message ? error.message : String(error) })
        } finally {
          setBusy(false)
        }
      }
      const current = res?.scope === scope && res?.exact === exact ? res : null
      const hits = current?.hits || []
      return h('section', { className: 'kbx-card' },
        h('h2', { className: 'kbx-h2' }, '搜索记忆'),
        h('form', { className: 'kbx-search-form', onSubmit: run, role: 'search' },
          h('div', { className: 'kbx-search-entry' },
            h('input', {
              ref: searchInput, className: 'kbx-in', type: 'search', value: q, 'aria-label': '搜索记忆',
              placeholder: exact ? '输入完整命令、路径或关键词' : '输入问题，例如 Keil 怎么批量构建',
              onChange: (event) => setQ(event.target.value),
            }),
            h('button', { className: 'kbx-btn kbx-primary', type: 'submit', disabled: busy || !q.trim() }, busy ? '搜索中…' : '搜索'),
          ),
          h('div', { className: 'kbx-filter-row' },
            h('label', { className: 'kbx-filter' },
              h('span', { className: 'kbx-dim' }, '方式'),
              h('select', { className: 'kbx-in', value: exact ? 'exact' : 'semantic', disabled: busy, onChange: (e) => setMode(e.target.value) },
                h('option', { value: 'semantic', disabled: !consent }, '语义检索'),
                h('option', { value: 'exact' }, '字面匹配'),
              )),
            h(LibrarySelect, { label: '范围', allLabel: '全部知识库', value: scope, items: available, disabled: busy,
              onChange: (value) => { onSelect(value); setRes(null) } }),
          ),
        ),
        busy ? h('p', { role: 'status', className: 'kbx-dim kbx-feedback' }, '正在搜索…') : null,
        current?.ok === false ? h('div', { className: 'kbx-err kbx-feedback', role: 'alert' }, current.message) : null,
        current?.ok === true ? h('div', { className: 'kbx-list kbx-feedback' },
          h('div', { className: 'kbx-dim', role: 'status' }, current.message,
            hits.length ? ' · ' + (current.exact ? '字面匹配' : current.usedRerank ? '语义检索 · 已精排' : '语义检索') : ''),
          (current.warnings || []).length ? h('ul', { className: 'kbx-note' },
            current.warnings.map((warning) => h('li', { key: warning }, warning))) : null,
          hits.map((hit) => h('article', { key: hit.kb + '/' + hit.id, className: 'kbx-item' },
            h('div', { className: 'kbx-item-head' },
              h('div', { className: 'kbx-item-meta' },
                h('span', { className: 'kbx-chip' }, KIND_LABELS[hit.kind] || hit.kind),
                h('span', { className: 'kbx-dim kbx-record' }, hit.kb + '/' + hit.id),
              ),
              !current.exact ? h('span', { className: 'kbx-dim' }, '相关度 ' + Number(hit.score).toFixed(3)) : null,
            ),
            h(EntryBody, { content: hit.content }),
          )),
        ) : null,
      )
    }

    function Evaluation({ consent }) {
      const [busy, setBusy] = React.useState(false)
      const [result, setResult] = React.useState(null)
      const run = async () => {
        setBusy(true)
        setResult(null)
        try {
          const payload = await api('/eval', { method: 'POST', body: JSON.stringify({ k: 5 }) })
          setResult({ ok: true, text: payload.message })
        } catch (error) {
          setResult({ ok: false, text: error.message || String(error) })
        } finally {
          setBusy(false)
        }
      }
      return h('section', { className: 'kbx-card' },
        h('div', { className: 'kbx-section-head' },
          h('h2', { className: 'kbx-h2' }, '召回评估'),
          h('button', { className: 'kbx-btn', disabled: busy || !consent, onClick: run }, busy ? '评估中…' : '运行评估'),
        ),
        !consent ? h('p', { className: 'kbx-note' }, '运行评估需要先同意模型调用。') : null,
        result ? h('pre', { className: 'kbx-report kbx-feedback' + (result.ok ? '' : ' kbx-err'), role: result.ok ? 'status' : 'alert' }, result.text) : null,
      )
    }

    // ── 库与待审 ─────────────────────────────────────────────

    function Libraries(props) {
      const libs = props.libraries || []
      const [busy, setBusy] = React.useState(false)
      const open = async (target) => {
        setBusy(true)
        try {
          await revealPath(target)
        } catch (error) {
          props.onToast(error.message || String(error))
        } finally {
          setBusy(false)
        }
      }
      const groups = [
        { title: '总库', items: libs.filter((l) => l.kind === 'global') },
        { title: '项目库', items: libs.filter((l) => l.kind === 'project') },
        { title: '其他', items: libs.filter((l) => l.kind === 'other') },
      ].filter((g) => g.items.length > 0)

      return h('section', { className: 'kbx-card' },
        h('div', { className: 'kbx-section-head' },
          h('h2', { className: 'kbx-h2' }, '知识库列表'),
          h('button', { className: 'kbx-btn kbx-sm kbx-ghost', disabled: busy || !props.root, onClick: () => open(props.root) }, '打开存储目录')),
        libs.length === 0
          ? h('p', { className: 'kbx-empty' }, '暂无知识库。可以让 Agent 保存一条记忆。')
          : groups.map((group) => h('div', { key: group.title },
              h('h3', { className: 'kbx-grp' }, group.title),
              h('div', { className: 'kbx-list' }, group.items.map((lib) => h('div', { key: lib.name, className: 'kbx-item' },
                h('div', { className: 'kbx-item-head' },
                  h('div', { className: 'kbx-record' },
                    h('strong', null, lib.name),
                    h('div', { className: 'kbx-dim' }, lib.notes + ' 条已发布' + (lib.staged > 0 ? ' · ' + lib.staged + ' 条待审' : '')),
                  ),
                  h('div', { className: 'kbx-actions' },
                    props.onSearch && lib.notes > 0 ? h('button', { className: 'kbx-btn kbx-sm', onClick: () => props.onSearch(lib.name), 'aria-label': '检索 ' + lib.name }, '检索') : null,
                    h('button', { className: 'kbx-btn kbx-sm kbx-ghost', disabled: busy, title: lib.dir || '', onClick: () => open(lib.dir) }, '跳转'),
                  ),
                ),
              ))),
            )),
      )
    }

    function Staging({ staging, libraries, busy, loading, consent, onSelect, onPromote, onReject }) {
      const [confirmAll, setConfirmAll] = React.useState(false)
      const kb = staging.kb
      const items = staging.items || []
      const total = staging.total ?? items.length
      const options = libraries.map((lib) => ({ name: lib.name, label: lib.name + '（' + lib.staged + '）' }))
      if (!options.some((item) => item.name === kb)) options.push({ name: kb, label: kb + '（' + total + '）' })
      return h('section', { className: 'kbx-card' },
        h('div', { className: 'kbx-section-head' },
          h('h2', { className: 'kbx-h2' }, '待审条目'),
          h(LibrarySelect, { label: '知识库', value: kb, items: options, disabled: busy || loading, onChange: onSelect })),
        items.length > 0 ? h('div', { className: 'kbx-section-head kbx-feedback' },
          h('span', { className: 'kbx-dim' }, '共 ' + total + ' 条' + (total > items.length ? '，显示最近 ' + items.length + ' 条' : '')),
          h('div', { className: 'kbx-actions' },
            h('button', { className: 'kbx-btn kbx-sm', disabled: busy || loading || !consent, onClick: () => onPromote({ kb, all: true }) }, '全部发布'),
            h('button', { className: 'kbx-btn kbx-sm kbx-ghost', disabled: busy || loading, onClick: () => setConfirmAll(true) }, '全部丢弃'),
          ),
        ) : null,
        confirmAll && total > 0 ? h('div', { className: 'kbx-confirm kbx-section-head' },
          h('span', { className: 'kbx-dim' }, '丢弃 ' + kb + ' 的全部 ' + total + ' 条待审记忆？'),
          h('div', { className: 'kbx-actions' },
            h('button', { className: 'kbx-btn kbx-sm', onClick: () => setConfirmAll(false) }, '取消'),
            h('button', { className: 'kbx-btn kbx-sm', disabled: busy || loading, onClick: async () => {
              if (await onReject({ kb, all: true })) setConfirmAll(false)
            } }, '确认丢弃'),
          )
        ) : null,
        items.length === 0
          ? h('p', { className: 'kbx-empty' }, '当前库没有待审条目。')
          : h('div', { className: 'kbx-list' }, items.map((item) => h('article', { key: item.id, className: 'kbx-item' },
              h('div', { className: 'kbx-item-head' },
                h('div', { className: 'kbx-item-meta' },
                  h('span', { className: 'kbx-chip' }, KIND_LABELS[item.kind] || '笔记'),
                  h('span', { className: 'kbx-dim' }, fmtTime(item.ts)),
                  (item.tags || []).slice(0, 3).map((tag) => h('span', { key: tag, className: 'kbx-dim kbx-record' }, '#' + tag)),
                ),
                h('div', { className: 'kbx-actions' },
                  h('button', { className: 'kbx-btn kbx-sm', disabled: busy || loading || !consent, onClick: () => onPromote({ kb, ids: [item.id] }) }, '发布'),
                  h('button', { className: 'kbx-btn kbx-sm kbx-ghost', disabled: busy || loading, onClick: () => onReject({ kb, ids: [item.id] }) }, '丢弃'),
                ),
              ),
              h(EntryBody, { content: item.content }),
              item.reason ? h('p', { className: 'kbx-note' }, item.reason) : null,
            ))),
      )
    }

    function MeterLine(props) {
      const meter = props.meter || { embedTokens: 0, rerankDocs: 0, llmCalls: 0 }
      return h('p', { className: 'kbx-dim', style: { marginTop: '14px' } },
        '当前库用量：向量化 ' + meter.embedTokens + ' Token · 精排 ' + meter.rerankDocs + ' 段 · 生成 ' + meter.llmCalls + ' 次')
    }


    function PanelHeader({ state, onRefresh, disabled }) {
      return h('header', { className: 'kbx-head' },
        h('div', { className: 'kbx-title' },
          h(KbIcon, { size: 23 }),
          h('h1', { className: 'kbx-h1' }, '记忆工作台'),
          state?.version ? h('span', { className: 'kbx-ver' }, 'v' + (state.version || '—')) : null,
        ),
        state ? h('button', { className: 'kbx-btn kbx-sm', onClick: onRefresh, disabled }, '刷新') : null,
      )
    }

    function ConsentNotice({ busy, onConsent }) {
      return h('div', { className: 'kbx-warn kbx-section-head' },
        h('span', null, '字面匹配在本机运行。语义检索、发布和自动提炼需要向配置的模型服务发送文本。'),
        h('button', { className: 'kbx-btn kbx-sm', disabled: busy, onClick: onConsent }, '同意模型调用'),
      )
    }

    function Status({ error, load }) {
      return error ? h('div', { className: 'kbx-err kbx-section-head', role: 'alert' },
        h('span', { className: 'kbx-record' }, error),
        load ? h('button', { className: 'kbx-btn kbx-sm', onClick: load }, '重试') : null,
      ) : h('p', { className: 'kbx-empty', role: 'status' }, '正在读取知识库…')
    }

    function ReviewSection({ kb }) {
      const state = kb.state
      return h(Staging, {
        key: state.staging.kb,
        staging: state.staging,
        libraries: state.libraries || [],
        busy: kb.busy,
        loading: kb.loading,
        consent: state.consent,
        onSelect: kb.load,
        onPromote: (body) => kb.act('/promote', body),
        onReject: (body) => kb.act('/reject', body),
      })
    }

    function KbPage() {
      const kb = useKb()
      const state = kb.state
      const [tab, setTab] = React.useState('search')
      const [searchLibrary, setSearchLibrary] = React.useState('')
      const searchInput = React.useRef(null)
      const libraries = state?.libraries || []
      const staged = libraries.reduce((sum, lib) => sum + lib.staged, 0)
      const tabs = [
        { id: 'search', title: '检索' },
        { id: 'libraries', title: '目录', count: libraries.length },
        { id: 'review', title: '待审', count: staged || undefined },
        { id: 'settings', title: '设置' },
      ]
      const searchInLibrary = (name) => {
        setSearchLibrary(name)
        setTab('search')
        requestAnimationFrame(() => searchInput.current?.focus())
      }
      return h('div', { className: 'kbx-scope kbx-page' },
        h('div', { className: 'kbx-sheet kbx-stack' },
          h(PanelHeader, { state, onRefresh: kb.load, disabled: kb.busy || kb.loading }),
          state ? h(React.Fragment, null,
            !state.consent ? h(ConsentNotice, { busy: kb.busy, onConsent: () => kb.act('/consent', {}) }) : null,
            kb.error ? h(Status, { error: kb.error }) : null,
            h('nav', { className: 'kbx-nav', 'aria-label': '知识库视图' },
              tabs.map((item) => h('button', {
                type: 'button', key: item.id, className: 'kbx-btn',
                'aria-pressed': tab === item.id, onClick: () => setTab(item.id),
              }, item.title,
              item.count !== undefined ? h('span', { className: 'kbx-count' }, item.count) : null)),
            ),
            h('div', { hidden: tab !== 'search' },
              h('div', { className: 'kbx-stack' },
                h(SearchBox, { consent: state.consent, libraries, selectedKb: searchLibrary, onSelect: setSearchLibrary, searchInput }),
                h(Evaluation, { consent: state.consent }),
              ),
            ),
            h('div', { hidden: tab !== 'libraries' },
              h(Libraries, { libraries, root: state.store.root, onToast: kb.setToast, onSearch: searchInLibrary }),
            ),
            h('div', { hidden: tab !== 'review' },
              h(ReviewSection, { kb }),
              h(MeterLine, { meter: state.meter }),
            ),
            h('div', { hidden: tab !== 'settings' },
              h('section', { className: 'kbx-card' },
                h(Settings, {
                  state,
                  active: tab === 'settings',
                  onSave: (body) => kb.act('/config', body),
                  onTest: (body) => api('/test', { method: 'POST', body: JSON.stringify(body) }),
                  onModels: (body) => api('/models', { method: 'POST', body: JSON.stringify(body) }),
                  onToast: kb.setToast,
                }),
              ),
            ),
          ) : h(Status, { error: kb.error, load: kb.load }),
        ),
        h('div', { className: 'kbx-toast' + (kb.toast ? ' kbx-on' : ''), role: 'status' }, kb.toast),
      )
    }

    function KbPanel() {
      const kb = useKb()
      const state = kb.state
      return h('div', { className: 'kbx-scope kbx-rail' },
        h('div', { className: 'kbx-stack' },
          h(PanelHeader, { state, onRefresh: kb.load, disabled: kb.busy || kb.loading }),
          state ? h(React.Fragment, null,
            kb.error ? h(Status, { error: kb.error }) : null,
            !state.consent ? h(ConsentNotice, { busy: kb.busy, onConsent: () => kb.act('/consent', {}) }) : null,
            h(ReviewSection, { kb }),
            h(Libraries, { libraries: state.libraries, root: state.store.root, onToast: kb.setToast }),
          ) : h(Status, { error: kb.error, load: kb.load }),
        ),
        h('div', { className: 'kbx-toast' + (kb.toast ? ' kbx-on' : ''), role: 'status' }, kb.toast),
      )
    }

    function KbIcon(props) {
      const size = props && props.size ? props.size : 16
      return h('svg', {
        width: size, height: size, viewBox: '0 0 16 16', fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round',
        'aria-hidden': true,
      },
        h('path', { d: 'M2.5 4h6' }),
        h('path', { d: 'M2.5 8h4.5' }),
        h('path', { d: 'M2.5 12h6' }),
        h('circle', { cx: 10.8, cy: 8, r: 2.6 }),
        h('path', { d: 'M12.8 10.1 L14.2 11.5' }),
      )
    }

    function effect(ctx, body) {
      if (typeof ctx.effect === 'function') return ctx.effect(body)
      return body()
    }

    function apply(ctx) {
      runtime = { session: null, picker: null }
      injectStyles()

      // 目录选择 / 在文件管理器打开：必须声明 inject，并在回调里取引用
      const wireRemote = () => {
        if (typeof ctx.inject !== 'function') return
        ctx.inject(['remote', 'remote.session', 'remote.directoryPicker'], (scope) => {
          runtime.session = scope.remote?.session ?? null
          runtime.picker = scope.remote?.directoryPicker ?? null
        })
      }
      guard('remote.inject', wireRemote)

      guard('sidebar.panellist', () => effect(ctx, () => ctx.slots.inject('sidebar.panellist', () =>
        ctx.slots.register({
          name: 'sidebar.panellist',
          id: PANEL_ID,
          order: 25,
          label: '记忆工作台',
        }, KbIcon))))

      guard('main', () => effect(ctx, () => ctx.slots.inject('main', () =>
        ctx.slots.register({ name: 'main', key: PANEL_ID }, KbPage))))

      guard('sidebarRightTabs', () => effect(ctx, () => ctx.sidebarRightTabs.register({
        id: ID,
        kind: 'memory-workbench',
        title: () => '记忆工作台',
        guide: { order: 40, title: () => '记忆工作台', description: () => '检索、待审条目与多库状态' },
      })))

      guard('sidebar.right.pane.tab', () => effect(ctx, () => ctx.slots.inject('sidebar.right.pane.tab', () =>
        ctx.slots.register({ name: 'sidebar.right.pane.tab', key: ID }, KbPanel))))
    }

    exports.apply = apply
    exports.inject = ['slots', 'sidebarRightTabs']
    exports.KbPage = KbPage
    exports.KbPanel = KbPanel
    exports.KbIcon = KbIcon
    exports.Settings = Settings
    exports.pickFolder = pickFolder
    exports.revealPath = revealPath
    return module.exports
  },
})
