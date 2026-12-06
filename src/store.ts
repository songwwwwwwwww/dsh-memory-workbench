/**
 * 存储层：一个库 = 一个目录。
 *
 *   <root>/<kb>/meta.json        库元数据（embedding 模型/维度/计数）
 *   <root>/<kb>/notes.json       已发布条目（纯文本，人可直接读）
 *   <root>/<kb>/staging.json     待审条目（不进检索）
 *   <root>/<kb>/vectors.bin      向量（Float32 平铺，可随时重建）
 *   <root>/<kb>/vectors.idx.json 向量索引（id → 偏移）
 *   <root>/<kb>/meter.json       token / 调用次数账本
 *
 * 设计前提：**数据是文本，向量只是派生物**。删掉两个 vectors.* 文件不丢任何知识，
 * kb_library({action:"reindex"}) 就能重建。
 */
import { mkdir, readFile, readdir, rename, stat, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'

export const KINDS = ['note', 'decision', 'warning', 'idea', 'fact', 'howto'] as const
export type NoteKind = typeof KINDS[number]

export interface NoteSource {
  sessionId?: string
  turn?: number
  origin?: string
  file?: string
  evidence?: 'user-quote'
}

export interface Note {
  id: string
  ts: number
  kind: NoteKind
  tags: string[]
  content: string
  source?: NoteSource
  confidence?: number
  /** 该条目取代了哪条旧结论（旧条目已从库中移除） */
  supersedes?: { id: string; ts: number }
}

export interface StagedItem extends Note {
  reason?: string
}

export interface KbMeta {
  version: 1
  name: string
  title?: string
  createdAt: number
  updatedAt: number
  embeddingModel?: string
  embeddingEndpoint?: string
  dimension?: number
  noteCount: number
  stagedCount: number
}

export interface RuntimeSettings {
  version: 1
  /** 库根目录；由 kb_library({action:"setup"}) 写入 */
  storageRoot?: string
  /** 出站同意记录：会话内容会发给 embedding/生成 API */
  consent?: { at: number; version: number }
  /** 面板里改写的配置覆盖层（不含密钥；密钥走 credentials） */
  config?: Record<string, unknown>
  updatedAt?: number
}

export interface MeterTotals {
  embedCalls: number
  embedTexts: number
  embedTokens: number
  rerankCalls: number
  rerankDocs: number
  llmCalls: number
  llmPromptTokens: number
  llmCompletionTokens: number
}

export interface Meter {
  version: 1
  updatedAt: number
  totals: MeterTotals
  byDay: Record<string, MeterTotals>
}

export interface LoadedKb {
  dir: string
  meta: KbMeta
  notes: Note[]
  staged: StagedItem[]
  vectors: Map<string, Float32Array>
  dimension: number
}

const EMPTY_TOTALS = (): MeterTotals => ({
  embedCalls: 0,
  embedTexts: 0,
  embedTokens: 0,
  rerankCalls: 0,
  rerankDocs: 0,
  llmCalls: 0,
  llmPromptTokens: 0,
  llmCompletionTokens: 0,
})

/** $DSH_HOME，缺省 ~/.dsh */
export function dshHome(): string {
  const fromEnv = process.env.DSH_HOME
  return fromEnv && fromEnv.trim() !== '' ? fromEnv : path.join(os.homedir(), '.dsh')
}

export function runtimeSettingsPath(): string {
  return path.join(dshHome(), 'kb', 'settings.json')
}

export async function readJson<T>(file: string, fallback: T): Promise<T> {
  try {
    return JSON.parse(await readFile(file, 'utf8')) as T
  } catch {
    return fallback
  }
}

/** 原子写：临时文件 + rename，避免半写损坏。 */
export async function writeJson(file: string, value: unknown): Promise<void> {
  await mkdir(path.dirname(file), { recursive: true })
  const tmp = `${file}.${process.pid}.tmp`
  await writeFile(tmp, JSON.stringify(value, null, 2), 'utf8')
  await rename(tmp, file)
}

export async function readRuntimeSettings(): Promise<RuntimeSettings> {
  const file = runtimeSettingsPath()
  const raw = await readJson<RuntimeSettings>(file, { version: 1 })
  return raw && raw.version === 1 ? raw : { version: 1 }
}

/**
 * 同步版运行时设置读取：专供系统提示词 section.text 使用。
 * 宿主的 systemPrompt.assemble() 是同步消费 section.text 的（不会 await Promise），
 * 因此提示词里的动态事实必须用同步函数 + 同步 IO 取，否则 text 会是 Promise，
 * 核心 interpolate() 对 Promise 调 indexOf 会抛 "text.indexOf is not a function"。
 */
export function readRuntimeSettingsSync(): RuntimeSettings {
  try {
    const raw = JSON.parse(readFileSync(runtimeSettingsPath(), 'utf8')) as RuntimeSettings
    return raw && raw.version === 1 ? raw : { version: 1 }
  } catch {
    return { version: 1 }
  }
}

export async function readConfigOverrides(): Promise<Record<string, unknown>> {
  const settings = await readRuntimeSettings()
  return settings.config && typeof settings.config === 'object' ? { ...settings.config } : {}
}

export async function writeConfigOverrides(patch: Record<string, unknown>): Promise<void> {
  await updateRuntimeSettings((settings) => ({
    config: { ...settings.config, ...patch },
  }))
}

export async function writeRuntimeSettings(patch: Partial<RuntimeSettings>): Promise<RuntimeSettings> {
  return updateRuntimeSettings(() => patch)
}

async function updateRuntimeSettings(patch: (settings: RuntimeSettings) => Partial<RuntimeSettings>): Promise<RuntimeSettings> {
  const file = runtimeSettingsPath()
  return withWriteLock(file, async () => {
    const current = await readRuntimeSettings()
    const next: RuntimeSettings = { ...current, ...patch(current), version: 1, updatedAt: Date.now() }
    await writeJson(file, next)
    return next
  })
}

/** 存储根解析：config > 运行时设置 > $DSH_HOME/kb */
export async function resolveStorageRoot(configRoot?: string): Promise<{ root: string; source: 'config' | 'settings' | 'default' }> {
  const cfg = configRoot?.trim()
  if (cfg) return { root: path.resolve(cfg), source: 'config' }
  const settings = await readRuntimeSettings()
  const fromSettings = settings.storageRoot?.trim()
  if (fromSettings) return { root: path.resolve(fromSettings), source: 'settings' }
  return { root: path.join(dshHome(), 'kb'), source: 'default' }
}

export function assertKbName(name: string): string {
  const trimmed = name.trim()
  if (!/^[A-Za-z0-9._-]{1,64}$/.test(trimmed)) {
    throw new Error(`库名不合法：${JSON.stringify(name)}（只允许字母、数字、点、下划线、减号，1-64 字符）`)
  }
  if (trimmed === '.' || trimmed === '..') throw new Error('库名不能是 . 或 ..')
  return trimmed
}

function canonicalPath(value: string): string {
  const resolved = path.resolve(value)
  try {
    return realpathSync.native(resolved)
  } catch {
    return resolved
  }
}

function pathKey(value: string): string {
  return process.platform === 'win32' ? value.toLowerCase() : value
}

function projectRoot(start: string): string {
  for (let current = start; ; current = path.dirname(current)) {
    const marker = path.join(current, '.git')
    if (existsSync(marker)) {
      try {
        if (statSync(marker).isFile()) {
          const gitDir = /^gitdir:\s*(.+)$/m.exec(readFileSync(marker, 'utf8'))?.[1]?.trim()
          if (gitDir) {
            const privateDir = path.resolve(current, gitDir)
            const common = canonicalPath(path.resolve(privateDir, readFileSync(path.join(privateDir, 'commondir'), 'utf8').trim()))
            if (path.basename(common) === '.git') return path.dirname(common)
          }
        }
      } catch {
        // 子模块和普通仓库使用自己的工作目录。
      }
      return current
    }
    if (path.dirname(current) === current) return start
  }
}

/** 显式绑定兼容旧库。新库按规范化项目根目录生成稳定标识。 */
export function projectKbName(cwd: string | undefined, prefix: string, aliases: Record<string, string> = {}): string | undefined {
  if (!cwd) return undefined
  const start = canonicalPath(cwd)
  const root = projectRoot(start)
  const identity = pathKey(root)
  const activePath = pathKey(start)
  const mappings = Object.entries(aliases).map(([dir, kb]) => ({ dir: pathKey(canonicalPath(dir)), kb }))
  mappings.sort((a, b) => b.dir.length - a.dir.length)
  for (const { dir, kb } of mappings) {
    const relative = path.relative(dir, activePath)
    if (identity === dir || (!path.isAbsolute(relative) && relative !== '..' && !relative.startsWith('..' + path.sep))) {
      return assertKbName(kb)
    }
  }
  const hash = createHash('sha256').update(identity).digest('hex').slice(0, 12)
  const slug = path.basename(root).toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '') || 'workspace'
  return assertKbName(prefix.slice(0, 32) + slug.slice(0, 51 - Math.min(prefix.length, 32)) + '-' + hash)
}

export function kbDir(root: string, name: string): string {
  return path.join(root, assertKbName(name))
}

const writeChains = new Map<string, Promise<unknown>>()

/** 串行执行同一库的完整读改写操作。失败后释放队列。 */
export async function withWriteLock<T>(target: string, run: () => Promise<T>): Promise<T> {
  const resolved = path.resolve(target)
  const key = pathKey(path.join(canonicalPath(path.dirname(resolved)), path.basename(resolved)))
  const previous = writeChains.get(key) ?? Promise.resolve()
  const current = previous.catch(() => undefined).then(run)
  writeChains.set(key, current)
  try {
    return await current
  } finally {
    if (writeChains.get(key) === current) writeChains.delete(key)
  }
}

export function newId(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`
}

export function fmtTs(ts: number): string {
  const d = new Date(ts)
  const p = (n: number): string => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

export function normalizeContent(text: string): string {
  return text.toLowerCase().replace(/[\s`*_#>\-—–·:：,，.。;；!！?？'"“”‘’()（）\[\]【】]+/g, '')
}

async function exists(file: string): Promise<boolean> {
  try {
    await stat(file)
    return true
  } catch {
    return false
  }
}

export async function listKbNames(root: string): Promise<string[]> {
  try {
    const entries = await readdir(root, { withFileTypes: true })
    return entries.filter((e) => e.isDirectory() && !e.name.startsWith('.')).map((e) => e.name).sort()
  } catch {
    return []
  }
}

async function readEntries<T>(file: string, key: string): Promise<T[]> {
  let raw: string
  try {
    raw = await readFile(file, 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
    throw error
  }
  const parsed = JSON.parse(raw)
  if (!Array.isArray(parsed?.[key])) throw new Error('知识库文件缺少有效的 ' + key + '：' + file)
  return parsed[key] as T[]
}

/** 读取主库文本，无需向量索引。 */
export function readNotes(dir: string): Promise<Note[]> {
  return readEntries<Note>(path.join(dir, 'notes.json'), 'notes')
}

/** 载入一个库；目录/文件缺失时返回空的合法状态，不抛错。 */
export async function loadKb(root: string, name: string): Promise<LoadedKb> {
  const dir = kbDir(root, name)
  const meta = await readJson<KbMeta>(path.join(dir, 'meta.json'), {
    version: 1,
    name,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    noteCount: 0,
    stagedCount: 0,
  })
  const notes = await readNotes(dir)
  const staged = await readEntries<StagedItem>(path.join(dir, 'staging.json'), 'items')
  const { vectors, dimension, embedding } = await loadVectors(dir)
  return {
    dir,
    meta: { ...meta, ...embedding, name, noteCount: notes.length, stagedCount: staged.length },
    notes,
    staged,
    vectors,
    dimension: dimension || meta.dimension || 0,
  }
}

type EmbeddingIdentity = Pick<KbMeta, 'embeddingModel' | 'embeddingEndpoint'>

interface VectorIndexFile {
  version: 1
  dim: number
  entries: Array<{ id: string; off: number; len: number }>
  checksum?: string
  embedding?: EmbeddingIdentity
}

async function loadVectors(dir: string): Promise<{ vectors: Map<string, Float32Array>; dimension: number; embedding?: EmbeddingIdentity }> {
  const idxFile = path.join(dir, 'vectors.idx.json')
  const binFile = path.join(dir, 'vectors.bin')
  const vectors = new Map<string, Float32Array>()
  if (!(await exists(idxFile)) || !(await exists(binFile))) return { vectors, dimension: 0 }
  const idx = await readJson<VectorIndexFile | undefined>(idxFile, undefined)
  if (!idx || !Array.isArray(idx.entries)) return { vectors, dimension: 0 }
  const buf = await readFile(binFile)
  if (buf.length % Float32Array.BYTES_PER_ELEMENT !== 0 ||
    (idx.checksum && createHash('sha256').update(buf).digest('hex') !== idx.checksum)) {
    return { vectors, dimension: 0 }
  }
  const floats = new Float32Array(buf.buffer, buf.byteOffset, Math.floor(buf.byteLength / 4))
  for (const entry of idx.entries) {
    if (!entry || !Number.isInteger(entry.off) || entry.off < 0 || entry.len !== idx.dim || entry.off + entry.len > floats.length) continue
    vectors.set(entry.id, floats.slice(entry.off, entry.off + entry.len))
  }
  return { vectors, dimension: idx.dim || 0, embedding: idx.embedding }
}

/** 用给定向量集合重建 vectors.bin / vectors.idx.json（删除条目时靠它压缩）。 */
export async function saveVectors(dir: string, notes: Note[], vectors: Map<string, Float32Array>, embedding?: EmbeddingIdentity): Promise<number> {
  const rows = notes
    .map((note) => ({ id: note.id, vec: vectors.get(note.id) }))
    .filter((row): row is { id: string; vec: Float32Array } => row.vec !== undefined && row.vec.length > 0)
  const dim = rows[0]?.vec.length ?? 0
  const flat = new Float32Array(rows.reduce((sum, row) => sum + row.vec.length, 0))
  let off = 0
  const entries: VectorIndexFile['entries'] = []
  for (const row of rows) {
    flat.set(row.vec, off)
    entries.push({ id: row.id, off, len: row.vec.length })
    off += row.vec.length
  }
  await mkdir(dir, { recursive: true })
  const tmp = path.join(dir, `vectors.bin.${process.pid}.tmp`)
  const payload = Buffer.from(flat.buffer, flat.byteOffset, flat.byteLength)
  await writeFile(tmp, payload)
  await rename(tmp, path.join(dir, 'vectors.bin'))
  await writeJson(path.join(dir, 'vectors.idx.json'), {
    version: 1, dim, entries, embedding, checksum: createHash('sha256').update(payload).digest('hex'),
  } satisfies VectorIndexFile)
  return dim
}

export async function saveNotes(dir: string, notes: Note[]): Promise<void> {
  await writeJson(path.join(dir, 'notes.json'), { version: 1, notes })
}

export async function saveStaging(dir: string, items: StagedItem[]): Promise<void> {
  await writeJson(path.join(dir, 'staging.json'), { version: 1, items })
}

export async function saveMeta(dir: string, meta: KbMeta): Promise<void> {
  await writeJson(path.join(dir, 'meta.json'), { ...meta, version: 1, updatedAt: Date.now() })
}

/** 读一个库的 meter；缺失时返回零账本。 */
export async function readMeter(dir: string): Promise<Meter> {
  const raw = await readJson<Meter | undefined>(path.join(dir, 'meter.json'), undefined)
  if (raw && raw.version === 1 && raw.totals) return raw
  return { version: 1, updatedAt: Date.now(), totals: EMPTY_TOTALS(), byDay: {} }
}

const meterChains = new Map<string, Promise<unknown>>()

/** 累加 meter（同目录写入串行化）。 */
export function bumpMeter(dir: string, delta: Partial<MeterTotals>): Promise<Meter> {
  const previous = meterChains.get(dir) ?? Promise.resolve()
  const next = previous.then(async () => {
    const meter = await readMeter(dir)
    const day = new Date().toISOString().slice(0, 10)
    const apply = (totals: MeterTotals): MeterTotals => {
      const out = { ...totals }
      for (const key of Object.keys(delta) as Array<keyof MeterTotals>) {
        const value = delta[key]
        if (typeof value === 'number' && Number.isFinite(value)) out[key] = (out[key] ?? 0) + value
      }
      return out
    }
    const updated: Meter = {
      version: 1,
      updatedAt: Date.now(),
      totals: apply(meter.totals),
      byDay: { ...meter.byDay, [day]: apply(meter.byDay[day] ?? EMPTY_TOTALS()) },
    }
    await writeJson(path.join(dir, 'meter.json'), updated)
    return updated
  })
  meterChains.set(dir, next.catch(() => undefined))
  return next
}

export function emptyTotals(): MeterTotals {
  return EMPTY_TOTALS()
}

export function addTotals(a: MeterTotals, b: MeterTotals): MeterTotals {
  const out = { ...a }
  for (const key of Object.keys(b) as Array<keyof MeterTotals>) out[key] = (out[key] ?? 0) + (b[key] ?? 0)
  return out
}

/** 先保留章节、段落、列表和围栏代码，再拆分超长块。 */
export function chunkText(text: string, size: number, overlap: number): string[] {
  const normalized = text.replace(/\r\n/g, '\n').trim()
  if (normalized === '') return []
  if (normalized.length <= size) return [normalized]

  const chunks: string[] = []
  const headings: Array<{ level: number; text: string }> = []
  let prefix = ''
  let content = ''
  let previous = ''
  const flush = (): void => {
    if (content !== '') chunks.push(prefix + content)
    content = ''
    previous = ''
  }
  const append = (block: string): void => {
    const limit = size - prefix.length
    if (content && content.length + block.length + 2 > limit) {
      const carry = previous.length <= overlap && previous.length + block.length + 2 <= limit ? previous : ''
      flush()
      content = carry
    }
    content = content ? [content, block].join('\n\n') : block
    previous = block
  }
  const prose = (block: string): void => {
    const limit = size - prefix.length
    for (const item of block.split(/(?=[①-⑳])/u)) {
      let rest = item.trimEnd()
      while (rest.length > limit) {
        const window = rest.slice(0, limit)
        const position = Math.max(window.lastIndexOf('。'), window.lastIndexOf('. '), window.lastIndexOf('；'), window.lastIndexOf('\n'))
        const cut = position >= limit / 2 ? position + 1 : limit
        append(rest.slice(0, cut).trimEnd())
        rest = rest.slice(cut).trimStart()
      }
      if (rest.trim() !== '') append(rest)
    }
  }

  let paragraph: string[] = []
  const flushParagraph = (): void => {
    prose(paragraph.join('\n'))
    paragraph = []
  }
  const lines = normalized.split('\n')
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]!
    const heading = /^ {0,3}(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line)
    const titledNote = index === 0 ? /^【([^】]{1,120})】[ \t]*(.*)$/.exec(line) : null
    const fence = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line)
    if (heading || titledNote) {
      flushParagraph()
      flush()
      const level = heading ? heading[1]!.length : 1
      while (headings.length && headings.at(-1)!.level >= level) headings.pop()
      headings.push({ level, text: heading ? heading[2]! : titledNote![1]! })
      const trail = headings.map((entry) => entry.text).join(' / ')
      prefix = '## ' + trail.slice(0, Math.floor(size / 4)) + '\n\n'
      if (titledNote?.[2]) paragraph.push(titledNote[2])
    } else if (fence) {
      flushParagraph()
      const marker = fence[1]!
      const opening = marker + fence[2]!
      const closing = new RegExp('^ {0,3}' + marker[0] + '{' + marker.length + ',}\\s*$')
      const limit = Math.max(1, size - prefix.length - opening.length - marker.length - 2)
      let body: string | undefined
      const appendCode = (part: string): void => append([opening, part, marker].join('\n'))
      while (index + 1 < lines.length) {
        let next = lines[++index]!
        if (closing.test(next)) break
        if (body !== undefined && body.length + next.length + 1 > limit) {
          appendCode(body)
          body = undefined
        }
        while (next.length > limit) {
          appendCode(next.slice(0, limit))
          next = next.slice(limit)
        }
        body = body === undefined ? next : [body, next].join('\n')
      }
      appendCode(body ?? '')
    } else if (line.trim() === '') {
      flushParagraph()
    } else {
      if (/^\s*(?:[-+*]|\d+[.)])\s+/.test(line)) flushParagraph()
      paragraph.push(line)
    }
  }
  flushParagraph()
  flush()
  return chunks.length ? chunks : [normalized]
}
