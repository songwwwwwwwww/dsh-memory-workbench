import { Config } from './config.js';
import { writeDiag } from './diag.js';
import { registerPanelApi } from './panel.js';
import { registerPrompt } from './prompt.js';
import { installTurnHook } from './refine.js';
import { readRuntimeSettingsSync } from './store.js';
import { registerTools } from './tools.js';
export const name = '@songwwwwwwwww/dsh-memory-workbench';
export const inject = ['tools'];
export { Config };
export function apply(ctx, config = {}) {
    // 活配置：cordis 默认值 + 运行时覆盖层（面板保存的东西）。保存后原地更新，热生效。
    const overrides = readRuntimeSettingsSync().config;
    const live = { ...config, ...overrides };
    const getConfig = () => live;
    const applyConfig = (patch) => {
        Object.assign(live, patch);
    };
    const log = (message) => {
        try {
            const logger = ctx.logger;
            if (logger?.warn)
                logger.warn(message);
            else
                console.warn(`[dsh-memory-workbench] ${message}`);
        }
        catch {
            // 日志失败不影响主流程
        }
    };
    const runtime = { pending: () => 0 };
    registerTools({
        ctx: ctx,
        getConfig,
        pendingJobs: () => runtime.pending(),
    });
    void writeDiag(ctx);
    // 系统提示词：主动提醒 agent 先用知识库。等 systemPrompt 服务就绪再挂。
    ctx.inject(['systemPrompt'], (scope) => {
        registerPrompt({ ctx: scope, getConfig }, () => runtime.pending());
    });
    // webServer 在 apply 阶段可能还没就绪：直接 ctx.get 会拿到 undefined，
    // 于是路由静默不注册（面板会打到静态 404、返回空 body）。用 ctx.inject 等它。
    ctx.inject(['webServer'], (scope) => {
        registerPanelApi({
            ctx: scope,
            getConfig,
            applyConfig,
        });
        void writeDiag(scope, { panelApiRegistered: true, panelApiPrefix: '/@songwwwwwwwww/dsh-memory-workbench/api' });
    });
    ctx.effect(() => {
        const hook = installTurnHook(ctx, getConfig, log);
        runtime.pending = () => hook.pending();
        return () => hook.dispose();
    }, '@songwwwwwwwww/dsh-memory-workbench: turn refine hook');
}
//# sourceMappingURL=index.js.map