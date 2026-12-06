import type { KbConfig } from './config.js';
import * as S from './store.js';
export interface Hit {
    kb: string;
    note: S.Note;
    score: number;
}
export interface StoreContext {
    root: string;
    source: 'config' | 'settings' | 'default';
}
export interface KbSelection {
    /** 写入落哪个库 */
    writeKb: string;
    /** 检索要搜哪些库（项目优先，总库兜底） */
    readKbs: string[];
    projectKb?: string;
    globalKb: string;
}
/**
 * 选库策略：
 * · 显式给了 kb → 只用它；
 * · 否则 写入 = 当前项目库（没有就总库），检索 = [项目库, 总库]；
 * · 没有会话目录（例如面板里）→ 只搜总库。
 */
export declare function selectKbs(config: KbConfig, cwd: string | undefined, explicitKb?: string): KbSelection;
export declare function storeContext(config: KbConfig): Promise<StoreContext>;
export declare function isConsented(config: KbConfig): Promise<boolean>;
/**
 * 同步版同意状态查询：供系统提示词 section.text 使用（宿主同步消费该函数，不能是 async）。
 * 语义与 isConsented 完全一致，只是用同步 IO。
 */
export declare function isConsentedSync(config: KbConfig): boolean;
export declare function ensureConsent(config: KbConfig): Promise<void>;
export interface RememberArgs {
    kb?: string;
    content: string;
    kind?: S.NoteKind;
    tags?: string[];
    /** true = 直接进主库并建向量；缺省进待审区（不花 embedding） */
    publish?: boolean;
    /** 取代这条旧条目：新条目写入时把旧条目从库中移除（避免同一事实堆多个版本） */
    replaceId?: string;
    source?: S.NoteSource;
    confidence?: number;
    reason?: string;
}
export declare function remember(ctx: any, config: KbConfig, args: RememberArgs): Promise<string>;
export interface SearchArgs {
    query: string;
    kbs?: string[];
    k?: number;
    rerank?: boolean;
    exact?: boolean;
}
export interface SearchOutcome {
    hits: Hit[];
    warnings: string[];
    usedRerank: boolean;
    exact?: boolean;
}
export declare function search(ctx: any, config: KbConfig, args: SearchArgs): Promise<SearchOutcome>;
export declare function formatHits(outcome: SearchOutcome): string;
export declare function readNote(config: KbConfig, kb: string, id: string): Promise<string>;
export interface AskArgs {
    question: string;
    kbs?: string[];
    k?: number;
    rerank?: boolean;
    maxTokens?: number;
}
export declare function ask(ctx: any, config: KbConfig, args: AskArgs): Promise<string>;
export interface PromoteArgs {
    kb?: string;
    ids?: string[];
    all?: boolean;
}
export declare function promote(ctx: any, config: KbConfig, args: PromoteArgs): Promise<string>;
export interface RejectArgs {
    kb?: string;
    ids?: string[];
    all?: boolean;
}
export declare function reject(config: KbConfig, args: RejectArgs): Promise<string>;
export interface IngestArgs {
    kb?: string;
    text: string;
    title?: string;
    file?: string;
    tags?: string[];
    kind?: S.NoteKind;
}
export declare function ingest(ctx: any, config: KbConfig, args: IngestArgs): Promise<string>;
export interface KbSummary {
    name: string;
    notes: number;
    staged: number;
    dimension: number;
    embeddingModel?: string;
    updatedAt: number;
}
export declare function listLibraries(config: KbConfig): Promise<{
    store: StoreContext;
    libraries: KbSummary[];
}>;
export declare function stats(config: KbConfig, kbName?: string): Promise<string>;
export declare function reindex(ctx: any, config: KbConfig, kbName?: string): Promise<string>;
export declare function dropLibrary(config: KbConfig, kbName: string, confirm: boolean): Promise<string>;
