/**
 * @songwwwwwwwww/dsh-memory-workbench — DSH 知识库（RAG）。
 *
 * 解决的问题：DSH 没有内建知识库，会话之间不共享事实；项目记忆散在 Markdown/JSON 里，
 * 只能靠关键词翻。本插件提供：
 *   · 多库（每库独立索引与 embedding 元数据）
 *   · 语义召回 + rerank 精排（embedding/rerank 走用户在面板里自填的端点与密钥）
 *   · 生成作答复用宿主 ctx.llm 的 provider/model（用户不必再填一份 LLM key）
 *   · 轮次收尾自动提炼进待审区（人工 promote 后才可检索）
 *   · 左栏入口 + 主区整页 + 右栏 tab：库状态、待审审阅、配置编辑（模型名 / URL / 密钥）
 *
 * 配置三层：cordis patch（默认与部署侧） < 运行时覆盖（面板写入 $DSH_HOME/kb/settings.json）
 * < 密钥（ctx.credentials，只存引用名）。面板保存后热生效，不重启。
 *
 * 规范：所有资源注册挂在 ctx.effect 上（热重载/卸载自动清理）。
 */
import type { Context } from '@deepseek-ai/cordis';
import { Config } from './config.js';
import type { KbConfig } from './config.js';
export declare const name = "@songwwwwwwwww/dsh-memory-workbench";
export declare const inject: string[];
export { Config };
export type { KbConfig };
export declare function apply(ctx: Context, config?: KbConfig): void;
