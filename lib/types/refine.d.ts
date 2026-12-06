/**
 * 自动提炼：轮次收尾时把本轮对话压成 0–N 条原子条目，写进待审区（staging）。
 *
 * 设计取舍：
 * · 通过 `session/event` 收集用户消息，在真正完成的 `turn/end` 入队；
 * · 后台只使用用户正文与最后一条助手回复，失败只记日志；
 * · 子 agent 会话跳过（origin === 'subagent' 或 delegationDepth > 0）。
 */
import type { KbConfig } from './config.js';
export interface TurnRuntime {
    dispose(): void;
    /** 待处理任务数（供 library stats 观察） */
    pending(): number;
}
export declare function installTurnHook(ctx: any, getConfig: () => KbConfig, log: (message: string) => void): TurnRuntime;
