/**
 * 系统提示词贡献：主动提醒 agent 用知识库。
 *
 * 挂在官方 `ctx.systemPrompt.section()` 上（和 tool-bash / tool-web 同一套机制）。
 *
 * 文案分两层：
 * 1. **静态规则**：Read / Write / Guard 三段（可被 config.promptText 整段替换）；
 * 2. **动态事实**：同意状态、自动提炼/自动审批阈值、后台队列——只在为真时追加一行，
 *    保证提示与工具的实际行为一致（没有这层，agent 会去撞必然报错的调用）。
 *
 * 长度纪律：默认文案控制在 1 KB 内。系统提示每轮都要付 token，
 * 这里只写「什么时候该用」，用法细节留在工具 description。
 */
import type { KbConfig } from './config.js';
/** 默认静态规则：Read / Write / Guard 三段式，短句、祈使句。 */
export declare const DEFAULT_RULES: string;
export interface PromptDeps {
    ctx: any;
    getConfig: () => KbConfig;
}
/**
 * 组装当前该注入的文案（导出便于测试）。
 * 注意：必须保持同步 —— 宿主的 systemPrompt.assemble() 同步调用 section.text，
 * 不会 await Promise；返回 Promise 会导致核心 interpolate() 抛
 * "text.indexOf is not a function"，每轮系统提示词组装都失败。
 */
export declare function buildPromptText(config: KbConfig, consented: boolean, pendingJobs?: number): string;
export declare function registerPrompt(deps: PromptDeps, pendingJobs: () => number): () => void;
