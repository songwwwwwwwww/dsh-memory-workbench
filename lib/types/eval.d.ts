import type { KbConfig } from './config.js';
export interface EvalCase {
    id: string;
    query: string;
    /** 期望命中的 note id（任一命中即算对） */
    expect: string[];
    /** 生成方式：manual / bootstrap */
    origin?: 'manual' | 'bootstrap';
    createdAt: number;
}
export interface EvalFile {
    version: 1;
    updatedAt: number;
    cases: EvalCase[];
}
export interface EvalCaseResult {
    id: string;
    query: string;
    expect: string[];
    /** 期望条目在结果里的最好名次（1 起；0 = 没进前 k） */
    rank: number;
    hitAt1: boolean;
    reciprocalRank: number;
    recall: number;
    topHit?: {
        id: string;
        score: number;
        kb: string;
        content: string;
    };
}
export interface EvalReport {
    total: number;
    k: number;
    unavailable: Array<{
        query: string;
        missing: string[];
        outsideScope: string[];
        skipped: boolean;
    }>;
    hitAt1: number;
    mrr: number;
    recallAtK: number;
    rerankUsed: boolean;
    elapsedMs: number;
    cases: EvalCaseResult[];
    failures: EvalCaseResult[];
}
export declare function evalFilePath(root: string): string;
export declare function readEvalFile(root: string): Promise<EvalFile>;
export declare function writeEvalFile(root: string, cases: EvalCase[]): Promise<EvalFile>;
export declare function addEvalCase(root: string, input: {
    query: string;
    expect: string[];
    origin?: 'manual' | 'bootstrap';
}): Promise<EvalCase>;
/** 校验基准目标，再对当前检索范围内的用例计分。 */
export declare function runEval(ctx: any, config: KbConfig, options?: {
    k?: number;
    kbs?: string[];
    rerank?: boolean;
}): Promise<EvalReport>;
/** 报告转人话（工具输出 / 面板共用）。 */
export declare function formatEvalReport(report: EvalReport): string;
/**
 * 用生成模型按笔记造问题。采样最近 limit 条（新知识更有代表性）。
 * @returns 新建的用例数
 */
export declare function bootstrapEval(ctx: any, config: KbConfig, limit: number): Promise<{
    added: number;
    skipped: number;
}>;
