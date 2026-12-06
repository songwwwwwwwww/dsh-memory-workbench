/**
 * 外部调用：embedding（OpenAI 兼容）、rerank（dashscope / cohere 双协议）、生成（复用宿主 ctx.llm）。
 *
 * 三条纪律：
 * 1. 密钥只经 ctx.credentials 解析，绝不出现在返回值、日志或文件里；
 * 2. 所有请求自带超时（AbortSignal.timeout），失败信息说清「哪个端点、什么状态码、多少字」；
 * 3. 每次调用都记账（meter.json），否则 RAG 的 token 在会话成本里是完全隐形的。
 *
 * 兼容性取舍：**运行时不 import @deepseek-ai/dsh-llm 与 dsh-credentials**
 * （桌面版把它们打进 asar，插件按真实路径解析时拿不到带 lib 的副本）。
 * 凭据引用只是 branded string，流式 chunk 自己拼即可 —— 少两个耦合点，多两份健壮。
 */
import type { KbConfig } from './config.js';
export declare class KbError extends Error {
    constructor(message: string);
}
/**
 * 密钥解析：ctx.credentials 优先（加密存储 + 引用解析），其次进程环境变量。
 * CredentialRef 在运行时就是 POSIX 环境变量名，所以这里直接传字符串。
 */
export declare function resolveKey(ctx: any, envName: string | undefined, label: string): Promise<string>;
/** 归一化：容忍用户把完整端点（…/compatible-mode/v1/embeddings）粘进 baseURL。 */
export declare function normalizeEmbeddingBase(base: string): string;
export interface EmbedOutcome {
    vectors: number[][];
    tokens: number;
}
/**
 * 批量取向量。逐批校验维度一致，第一次调用即可确定库维度。
 * @param meterDir 记账落点（库目录）；传 undefined 则不记。
 */
export declare function embedTexts(ctx: any, config: KbConfig, texts: string[], meterDir?: string, draftKey?: string): Promise<EmbedOutcome>;
export interface RerankHit {
    index: number;
    score: number;
}
/** 给「地址填错」这种最常见故障一句能照着改的提示。 */
export declare function rerankUrlHint(config: KbConfig): string;
/**
 * 精排。未配置端点或协议不识别时返回 undefined，让调用方退回向量排序（而不是整次检索失败）。
 */
export declare function rerankDocuments(ctx: any, config: KbConfig, query: string, documents: string[], topN: number, meterDir?: string, draftKey?: string): Promise<RerankHit[] | undefined>;
/**
 * 列出 embedding 端点下可用的模型名。用来把「模型名猜错」变成「下拉选」。
 * @returns 去重后的模型 id 列表（网关不返回时抛错，由调用方展示原文）
 */
export declare function listModels(ctx: any, config: KbConfig, draftKey?: string): Promise<string[]>;
/** rerank 端点下的模型名（部分网关不提供 /models，失败即返回空数组）。 */
export declare function listRerankModels(ctx: any, config: KbConfig, draftKey?: string): Promise<string[]>;
export interface ResolvedRoute {
    provider: string;
    model: string;
    /** 'config' = 配置显式指定；'host' = 当前会话默认模型 */
    source: 'config' | 'host';
}
export declare function generationCatalog(ctx: any, provider?: string): Promise<{
    providers: Array<{
        id: string;
        name: string;
    }>;
    models: string[];
    fallback?: ResolvedRoute;
}>;
/** 生成路由：配置优先，否则读当前会话默认模型。 */
export declare function resolveRoute(ctx: any, config: KbConfig): ResolvedRoute | undefined;
export interface CompleteOutcome {
    text: string;
    route: ResolvedRoute;
    inputTokens: number;
    outputTokens: number;
}
/**
 * 一次非流式补全：宿主只提供流式 API，这里自己消费 StreamChunk 拼文本。
 * chunk 形状见 @deepseek-ai/dsh-llm 的 StreamChunk：text-delta / usage / finish。
 */
export declare function completeText(ctx: any, config: KbConfig, options: {
    system: string;
    prompt: string;
    maxTokens?: number;
    purpose: 'kb-refine' | 'kb-answer' | 'kb-eval' | 'kb-test';
    meterDir?: string;
}): Promise<CompleteOutcome>;
