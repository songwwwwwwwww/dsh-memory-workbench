export declare const KINDS: readonly ["note", "decision", "warning", "idea", "fact", "howto"];
export type NoteKind = typeof KINDS[number];
export interface NoteSource {
    sessionId?: string;
    turn?: number;
    origin?: string;
    file?: string;
    evidence?: 'user-quote';
}
export interface Note {
    id: string;
    ts: number;
    kind: NoteKind;
    tags: string[];
    content: string;
    source?: NoteSource;
    confidence?: number;
    /** 该条目取代了哪条旧结论（旧条目已从库中移除） */
    supersedes?: {
        id: string;
        ts: number;
    };
}
export interface StagedItem extends Note {
    reason?: string;
}
export interface KbMeta {
    version: 1;
    name: string;
    title?: string;
    createdAt: number;
    updatedAt: number;
    embeddingModel?: string;
    embeddingEndpoint?: string;
    dimension?: number;
    noteCount: number;
    stagedCount: number;
}
export interface RuntimeSettings {
    version: 1;
    /** 库根目录；由 kb_library({action:"setup"}) 写入 */
    storageRoot?: string;
    /** 出站同意记录：会话内容会发给 embedding/生成 API */
    consent?: {
        at: number;
        version: number;
    };
    /** 面板里改写的配置覆盖层（不含密钥；密钥走 credentials） */
    config?: Record<string, unknown>;
    updatedAt?: number;
}
export interface MeterTotals {
    embedCalls: number;
    embedTexts: number;
    embedTokens: number;
    rerankCalls: number;
    rerankDocs: number;
    llmCalls: number;
    llmPromptTokens: number;
    llmCompletionTokens: number;
}
export interface Meter {
    version: 1;
    updatedAt: number;
    totals: MeterTotals;
    byDay: Record<string, MeterTotals>;
}
export interface LoadedKb {
    dir: string;
    meta: KbMeta;
    notes: Note[];
    staged: StagedItem[];
    vectors: Map<string, Float32Array>;
    dimension: number;
}
/** $DSH_HOME，缺省 ~/.dsh */
export declare function dshHome(): string;
export declare function runtimeSettingsPath(): string;
export declare function readJson<T>(file: string, fallback: T): Promise<T>;
/** 原子写：临时文件 + rename，避免半写损坏。 */
export declare function writeJson(file: string, value: unknown): Promise<void>;
export declare function readRuntimeSettings(): Promise<RuntimeSettings>;
/**
 * 同步版运行时设置读取：专供系统提示词 section.text 使用。
 * 宿主的 systemPrompt.assemble() 是同步消费 section.text 的（不会 await Promise），
 * 因此提示词里的动态事实必须用同步函数 + 同步 IO 取，否则 text 会是 Promise，
 * 核心 interpolate() 对 Promise 调 indexOf 会抛 "text.indexOf is not a function"。
 */
export declare function readRuntimeSettingsSync(): RuntimeSettings;
export declare function readConfigOverrides(): Promise<Record<string, unknown>>;
export declare function writeConfigOverrides(patch: Record<string, unknown>): Promise<void>;
export declare function writeRuntimeSettings(patch: Partial<RuntimeSettings>): Promise<RuntimeSettings>;
/** 存储根解析：config > 运行时设置 > $DSH_HOME/kb */
export declare function resolveStorageRoot(configRoot?: string): Promise<{
    root: string;
    source: 'config' | 'settings' | 'default';
}>;
export declare function assertKbName(name: string): string;
/** 显式绑定兼容旧库。新库按规范化项目根目录生成稳定标识。 */
export declare function projectKbName(cwd: string | undefined, prefix: string, aliases?: Record<string, string>): string | undefined;
export declare function kbDir(root: string, name: string): string;
/** 串行执行同一库的完整读改写操作。失败后释放队列。 */
export declare function withWriteLock<T>(target: string, run: () => Promise<T>): Promise<T>;
export declare function newId(): string;
export declare function fmtTs(ts: number): string;
export declare function normalizeContent(text: string): string;
export declare function listKbNames(root: string): Promise<string[]>;
/** 读取主库文本，无需向量索引。 */
export declare function readNotes(dir: string): Promise<Note[]>;
/** 载入一个库；目录/文件缺失时返回空的合法状态，不抛错。 */
export declare function loadKb(root: string, name: string): Promise<LoadedKb>;
type EmbeddingIdentity = Pick<KbMeta, 'embeddingModel' | 'embeddingEndpoint'>;
/** 用给定向量集合重建 vectors.bin / vectors.idx.json（删除条目时靠它压缩）。 */
export declare function saveVectors(dir: string, notes: Note[], vectors: Map<string, Float32Array>, embedding?: EmbeddingIdentity): Promise<number>;
export declare function saveNotes(dir: string, notes: Note[]): Promise<void>;
export declare function saveStaging(dir: string, items: StagedItem[]): Promise<void>;
export declare function saveMeta(dir: string, meta: KbMeta): Promise<void>;
/** 读一个库的 meter；缺失时返回零账本。 */
export declare function readMeter(dir: string): Promise<Meter>;
/** 累加 meter（同目录写入串行化）。 */
export declare function bumpMeter(dir: string, delta: Partial<MeterTotals>): Promise<Meter>;
export declare function emptyTotals(): MeterTotals;
export declare function addTotals(a: MeterTotals, b: MeterTotals): MeterTotals;
/** 先保留章节、段落、列表和围栏代码，再拆分超长块。 */
export declare function chunkText(text: string, size: number, overlap: number): string[];
export {};
