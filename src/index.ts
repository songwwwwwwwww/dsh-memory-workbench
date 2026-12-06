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
import type { Context } from '@deepseek-ai/cordis'
import { Config } from './config.js'
import type { KbConfig } from './config.js'
import { writeDiag } from './diag.js'
import { registerPanelApi } from './panel.js'
import { registerPrompt } from './prompt.js'
import { installTurnHook } from './refine.js'
import { readRuntimeSettingsSync } from './store.js'
import { registerTools } from './tools.js'

export const name = '@songwwwwwwwww/dsh-memory-workbench'
export const inject = ['tools']
export { Config }
export type { KbConfig }

export function apply(ctx: Context, config: KbConfig = {} as KbConfig): void {
  // 活配置：cordis 默认值 + 运行时覆盖层（面板保存的东西）。保存后原地更新，热生效。
  const overrides = readRuntimeSettingsSync().config
  const live: KbConfig = { ...config, ...overrides }
  const getConfig = (): KbConfig => live
  const applyConfig = (patch: Partial<KbConfig>): void => {
    Object.assign(live, patch)
  }

  const log = (message: string): void => {
    try {
      const logger = (ctx as any).logger
      if (logger?.warn) logger.warn(message)
      else console.warn(`[dsh-memory-workbench] ${message}`)
    } catch {
      // 日志失败不影响主流程
    }
  }

  const runtime = { pending: (): number => 0 }

  registerTools({
    ctx: ctx as any,
    getConfig,
    pendingJobs: () => runtime.pending(),
  })

  void writeDiag(ctx as any)

  // 系统提示词：主动提醒 agent 先用知识库。等 systemPrompt 服务就绪再挂。
  ctx.inject(['systemPrompt'], (scope: any) => {
    registerPrompt({ ctx: scope, getConfig }, () => runtime.pending())
  })

  // webServer 在 apply 阶段可能还没就绪：直接 ctx.get 会拿到 undefined，
  // 于是路由静默不注册（面板会打到静态 404、返回空 body）。用 ctx.inject 等它。
  ctx.inject(['webServer'], (scope: any) => {
    registerPanelApi({
      ctx: scope,
      getConfig,
      applyConfig,
    })
    void writeDiag(scope, { panelApiRegistered: true, panelApiPrefix: '/@songwwwwwwwww/dsh-memory-workbench/api' })
  })

  ctx.effect(() => {
    const hook = installTurnHook(ctx as any, getConfig, log)
    runtime.pending = () => hook.pending()
    return () => hook.dispose()
  }, '@songwwwwwwwww/dsh-memory-workbench: turn refine hook')
}
