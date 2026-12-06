/**
 * 面板 API：右栏 / 整页的配置与状态接口。
 *
 *   GET  /state             库、待审、meter、当前配置（密钥只回「配没配」，不回值）
 *   POST /consent           记录出站同意
 *   POST /promote|/reject   待审条目提升 / 丢弃
 *   POST /config            写配置（持久化到运行时设置，热生效，无需重启）
 *   POST /models|/test      用设置草稿读取候选模型或发出最小探测请求
 *
 * 三条硬规则：
 * 1. 密钥永远不进配置文件 —— 只写 ctx.credentials（引用名仍在配置里）；
 * 2. 任何返回值、日志都不回显密钥；
 * 3. 配置写进 $DSH_HOME/kb/settings.json 的 config 覆盖层，宿主重启后依然生效。
 */
import { readFile } from 'node:fs/promises';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Config } from './config.js';
import { completeText, embedTexts, generationCatalog, listModels, listRerankModels, normalizeEmbeddingBase, rerankDocuments, rerankUrlHint } from './http.js';
import { formatEvalReport, runEval } from './eval.js';
import * as KB from './kb.js';
import * as S from './store.js';
const PREFIX = '/@songwwwwwwwww/dsh-memory-workbench/api';
/** schema 自己的默认值（UI 用它显示「默认 X」，避免两处各写一份） */
const DEFAULTS = (() => {
    try {
        const all = Config({});
        // 凭据引用名属于部署配置，不进 UI（改了要动文件），这里连默认值也不外发
        for (const key of Object.keys(all)) {
            if (/ApiKeyEnv$/.test(key))
                delete all[key];
        }
        return all;
    }
    catch {
        return {};
    }
})();
const MAX_BODY = 512 * 1024;
/** 允许面板改写的键（白名单，防止写进无关字段） */
const EDITABLE_KEYS = [
    'storageRoot',
    'embeddingBaseURL',
    'embeddingModel',
    'embeddingBatchSize',
    'rerankBaseURL',
    'rerankModel',
    'rerankProtocol',
    'rerankTopN',
    'generationProvider',
    'generationModel',
    'maxAnswerTokens',
    'chunkSize',
    'chunkOverlap',
    'minTurnChars',
    'maxNotesPerTurn',
    'timeoutMs',
    'autoRefine',
    'promptInjection',
    'promptText',
    'promptAppend',
    'autoApprove',
    'autoApproveMinConfidence',
    'minTurnChars',
    'maxNotesPerTurn',
    'timeoutMs',
];
const NUMBER_RANGES = {
    embeddingBatchSize: [1, 64],
    rerankTopN: [1, 50],
    maxAnswerTokens: [64, 8192],
    chunkSize: [200, 8000],
    chunkOverlap: [0, 2000],
    minTurnChars: [0, 20000],
    maxNotesPerTurn: [1, 5],
    timeoutMs: [1000, 300000],
    autoApproveMinConfidence: [0, 1],
};
async function readBody(req) {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
        const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        size += buf.byteLength;
        if (size > MAX_BODY)
            throw new Error('请求体过大');
        chunks.push(buf);
    }
    if (chunks.length === 0)
        return {};
    try {
        return JSON.parse(Buffer.concat(chunks).toString('utf8'));
    }
    catch {
        throw new Error('请求体不是合法 JSON');
    }
}
function service(ctx, name) {
    try {
        return ctx.get?.(name);
    }
    catch {
        return undefined;
    }
}
/** 密钥是否已配置：凭据存储优先，其次环境变量；永远不回显值。 */
async function keyConfigured(ctx, ref) {
    if (!ref)
        return false;
    const credentials = service(ctx, 'credentials');
    if (credentials?.describe) {
        try {
            const info = await credentials.describe(ref);
            if (info && info.configured === true)
                return true;
        }
        catch {
            // 描述失败时退回环境变量
        }
    }
    return (process.env[ref] ?? '').trim() !== '';
}
async function buildConfig(ctx, config) {
    const store = await KB.storeContext(config);
    const defaultKb = S.assertKbName(config.defaultKb);
    const state = await S.loadKb(store.root, defaultKb);
    return {
        storageRoot: config.storageRoot ?? store.root,
        storageRootSource: store.source,
        embeddingBaseURL: config.embeddingBaseURL,
        embeddingModel: config.embeddingModel,
        embeddingKeyConfigured: await keyConfigured(ctx, config.embeddingApiKeyEnv ?? ''),
        rerankBaseURL: config.rerankBaseURL ?? '',
        rerankModel: config.rerankModel ?? '',
        rerankProtocol: config.rerankProtocol ?? 'dashscope',
        rerankKeyConfigured: await keyConfigured(ctx, config.rerankApiKeyEnv ?? ''),
        generationProvider: config.generationProvider ?? '',
        generationModel: config.generationModel ?? '',
        autoRefine: config.autoRefine !== false,
        promptInjection: config.promptInjection !== false,
        promptText: config.promptText ?? '',
        promptAppend: config.promptAppend ?? '',
        autoApprove: config.autoApprove === true,
        autoApproveMinConfidence: config.autoApproveMinConfidence ?? 0.7,
        chunkSize: config.chunkSize,
        chunkOverlap: config.chunkOverlap,
        embeddingBatchSize: config.embeddingBatchSize,
        rerankTopN: config.rerankTopN,
        maxAnswerTokens: config.maxAnswerTokens,
        minTurnChars: config.minTurnChars,
        maxNotesPerTurn: config.maxNotesPerTurn,
        timeoutMs: config.timeoutMs,
        dimension: state.meta.dimension ?? state.dimension ?? 0,
    };
}
/** 插件版本号（读一次缓存），供界面标题右侧显示 */
let versionCache;
async function pluginVersion() {
    if (versionCache !== undefined)
        return versionCache;
    let resolved = '0.0.0';
    try {
        const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
        const manifest = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'));
        if (typeof manifest.version === 'string')
            resolved = manifest.version;
    }
    catch {
        // 读不到就用占位版本，界面不该因此报错
    }
    versionCache = resolved;
    return resolved;
}
async function buildState(ctx, config, reviewKb) {
    const store = await KB.storeContext(config);
    const { libraries } = await KB.listLibraries(config);
    const defaultKb = S.assertKbName(config.defaultKb);
    const preferred = libraries.find((item) => item.name === defaultKb && item.staged > 0) ??
        libraries.find((item) => item.staged > 0);
    const requested = reviewKb ? S.assertKbName(reviewKb) : undefined;
    const stagingKb = libraries.find((item) => item.name === requested)?.name ?? preferred?.name ??
        libraries.find((item) => item.name === defaultKb)?.name ?? libraries[0]?.name ?? defaultKb;
    const state = await S.loadKb(store.root, stagingKb);
    const meter = await S.readMeter(state.dir);
    return {
        ok: true,
        version: await pluginVersion(),
        consent: await KB.isConsented(config),
        store: { root: store.root, source: store.source },
        defaultKb,
        autoRefine: config.autoRefine !== false,
        libraries: libraries.map((item) => ({
            name: item.name,
            dir: path.join(store.root, item.name),
            kind: (item.name === (config.globalKb || 'global')
                ? 'global'
                : item.name.startsWith(config.projectKbPrefix || 'proj-') ? 'project' : 'other'),
            notes: item.notes,
            staged: item.staged,
            dimension: item.dimension,
            embeddingModel: item.embeddingModel,
        })),
        staging: {
            kb: stagingKb,
            total: state.staged.length,
            items: state.staged.slice(-30).reverse().map((item) => ({
                id: item.id,
                ts: item.ts,
                kind: item.kind,
                tags: item.tags,
                content: item.content,
                reason: item.reason,
            })),
        },
        meter: {
            embedTokens: meter.totals.embedTokens,
            rerankDocs: meter.totals.rerankDocs,
            llmCalls: meter.totals.llmCalls,
        },
        defaults: DEFAULTS,
        config: await buildConfig(ctx, config),
    };
}
/** 逐字段校验并生成补丁；非法值直接抛错（返回给面板显示），不做静默纠正。 */
/** 明显是密钥的值不允许写进普通字段（防止把 key 粘到模型名/URL/目录里） */
const SECRET_LIKE = /^(sk-|Bearer\s|ghp_|xoxb-)|sk-[A-Za-z0-9._-]{16,}/;
function assertNotSecret(key, value) {
    if (value !== '' && SECRET_LIKE.test(value)) {
        throw new Error(`${key} 看起来是密钥而不是配置值。密钥请填到「密钥」输入框，它会写入凭据存储，不会进配置文件。`);
    }
}
function sanitizePatch(input) {
    const patch = {};
    if (input === null || typeof input !== 'object')
        throw new Error('配置必须是对象');
    for (const key of EDITABLE_KEYS) {
        if (!(key in input))
            continue;
        const raw = input[key];
        if (key === 'autoRefine' || key === 'autoApprove' || key === 'promptInjection') {
            patch[key] = raw === true;
            continue;
        }
        if (key in NUMBER_RANGES) {
            const value = typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : raw;
            const [min, max] = NUMBER_RANGES[key];
            if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
                throw new Error(`${key} 需要 ${min}-${max} 之间的数字`);
            }
            patch[key] = max <= 1 ? value : Math.round(value);
            continue;
        }
        if (typeof raw !== 'string')
            throw new Error(`${key} 需要字符串`);
        const value = raw.trim();
        if (key === 'rerankProtocol' && value !== '' && value !== 'dashscope' && value !== 'cohere') {
            throw new Error('rerankProtocol 只能是 dashscope 或 cohere');
        }
        if (key !== 'rerankProtocol')
            assertNotSecret(key, value);
        patch[key] = value;
    }
    return patch;
}
function modelTarget(value) {
    if (value === undefined)
        return 'embedding';
    if (value === 'embedding' || value === 'rerank' || value === 'generation')
        return value;
    throw new Error('未知的模型用途。');
}
function endpointOrigin(value) {
    try {
        const url = new URL(value);
        if ((url.protocol === 'https:' || url.protocol === 'http:') && !url.username && !url.password &&
            !url.search && !url.hash)
            return url.origin;
    }
    catch {
        // 用相同提示处理无效或不存在的地址。
    }
    return undefined;
}
function modelPreview(config, target, body) {
    const patch = sanitizePatch(body.draft ?? {});
    const draft = { ...config };
    const fieldNames = target === 'embedding' ? ['embeddingBaseURL', 'embeddingModel'] :
        target === 'rerank' ? ['rerankBaseURL', 'rerankModel', 'rerankProtocol'] : ['generationProvider', 'generationModel'];
    for (const field of fieldNames) {
        if (Object.hasOwn(patch, field))
            draft[field] = patch[field];
    }
    if (target === 'generation')
        return { draft };
    const urlField = target === 'embedding' ? 'embeddingBaseURL' : 'rerankBaseURL';
    const origin = endpointOrigin(draft[urlField] ?? '');
    if (!origin)
        throw new Error('请填写有效的 HTTP(S) 服务地址。');
    const key = typeof body.key === 'string' ? body.key.trim() || undefined : undefined;
    if (!key && origin !== endpointOrigin(config[urlField] ?? '')) {
        throw new Error('服务域名已变更，请填写该地址的密钥后再试。');
    }
    return { draft, key };
}
function checkGenerationPair(config) {
    if (Boolean(config.generationProvider?.trim()) !== Boolean(config.generationModel?.trim())) {
        throw new Error('指定生成模型时需要同时选择提供方和模型。');
    }
}
export function registerPanelApi(deps) {
    const { ctx, getConfig, applyConfig } = deps;
    const webServer = service(ctx, 'webServer');
    if (!webServer?.register)
        return () => { };
    return ctx.effect(() => webServer.register({
        kind: 'prefix',
        path: PREFIX,
        handler: async (req, res) => {
            const config = getConfig();
            const url = new URL(req.url ?? '/', 'http://localhost');
            const route = url.pathname.slice(PREFIX.length) || '/';
            const send = (status, payload) => {
                res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
                res.end(JSON.stringify(payload));
            };
            try {
                const reviewKb = url.searchParams.get('kb') || undefined;
                if (req.method === 'GET' && (route === '/state' || route === '/')) {
                    send(200, await buildState(ctx, config, reviewKb));
                    return;
                }
                if (req.method !== 'POST') {
                    send(405, { ok: false, message: '只支持 GET /state 与 POST /consent|/promote|/reject|/config|/test' });
                    return;
                }
                const body = await readBody(req);
                const kb = typeof body.kb === 'string' && body.kb.trim() !== '' ? body.kb : config.defaultKb;
                const searchKbs = async () => {
                    if (Array.isArray(body.kbs) && body.kbs.length > 0)
                        return body.kbs;
                    const globalKb = config.globalKb || config.defaultKb || 'global';
                    const prefix = config.projectKbPrefix || 'proj-';
                    const { libraries } = await KB.listLibraries(config);
                    const projects = libraries
                        .filter((item) => item.name.startsWith(prefix) && item.name !== globalKb)
                        .map((item) => item.name);
                    return [globalKb, ...projects];
                };
                if (route === '/consent') {
                    await S.writeRuntimeSettings({ consent: { at: Date.now(), version: 1 } });
                    send(200, { ok: true, message: '已记录同意', state: await buildState(ctx, config, reviewKb) });
                    return;
                }
                if (route === '/promote') {
                    const message = await KB.promote(ctx, config, {
                        kb,
                        ids: Array.isArray(body.ids) ? body.ids : undefined,
                        all: body.all === true,
                    });
                    send(200, { ok: true, message, state: await buildState(ctx, config, kb) });
                    return;
                }
                if (route === '/reject') {
                    const message = await KB.reject(config, {
                        kb,
                        ids: Array.isArray(body.ids) ? body.ids : undefined,
                        all: body.all === true,
                    });
                    send(200, { ok: true, message, state: await buildState(ctx, config, kb) });
                    return;
                }
                if (route === '/config') {
                    const patch = sanitizePatch(body.config ?? body);
                    if ('generationProvider' in patch || 'generationModel' in patch)
                        checkGenerationPair({ ...config, ...patch });
                    const embeddingChanged = ('embeddingModel' in patch && patch.embeddingModel !== config.embeddingModel) ||
                        ('embeddingBaseURL' in patch && normalizeEmbeddingBase(patch.embeddingBaseURL) !== normalizeEmbeddingBase(config.embeddingBaseURL));
                    // 密钥：只写凭据，绝不落配置
                    let keyMessage = '';
                    const apiKey = typeof body.apiKey === 'string' ? body.apiKey.trim() : '';
                    // 两套密钥各写各的凭据；引用名只来自配置（要改引用名请编辑设置文件）
                    const keys = [];
                    if (apiKey !== '')
                        keys.push({ target: 'embedding', value: apiKey });
                    const rawRerankKey = typeof body.rerankApiKey === 'string' ? body.rerankApiKey.trim() : '';
                    if (rawRerankKey !== '')
                        keys.push({ target: 'rerank', value: rawRerankKey });
                    for (const entry of keys) {
                        const ref = entry.target === 'rerank' ? config.rerankApiKeyEnv : config.embeddingApiKeyEnv;
                        if (typeof ref !== 'string' || ref.trim() === '') {
                            throw new Error(`缺少 ${entry.target} 的凭据引用名：请在设置文件里配置 apiKeyEnv`);
                        }
                        const credentials = service(ctx, 'credentials');
                        if (!credentials?.set) {
                            throw new Error('宿主没有可写的凭据服务：请改用环境变量 ' + ref + '，或用 DSH 设置的凭据页录入');
                        }
                        await credentials.set(ref.trim(), entry.value);
                    }
                    if (keys.length > 0)
                        keyMessage = `密钥已写入凭据（${keys.map((k) => k.target).join(' / ')}，不回显）`;
                    if (Object.keys(patch).length > 0) {
                        await S.writeConfigOverrides(patch);
                        applyConfig(patch);
                    }
                    const state = await buildState(ctx, config, reviewKb);
                    send(200, {
                        ok: true,
                        message: ['配置已保存并生效', keyMessage,
                            embeddingChanged && state.libraries.some((item) => item.notes > 0) ? '向量配置已变更，请为已有库重建索引' : '',
                        ].filter(Boolean).join('；'),
                        state,
                    });
                    return;
                }
                if (route === '/search') {
                    const query = typeof body.query === 'string' ? body.query.trim() : '';
                    if (query === '')
                        throw new Error('搜索词不能为空');
                    const outcome = await KB.search(ctx, config, {
                        query,
                        kbs: await searchKbs(),
                        k: typeof body.k === 'number' ? body.k : 5,
                        rerank: body.rerank !== false,
                        exact: body.exact === true,
                    });
                    send(200, {
                        ok: true,
                        message: outcome.hits.length === 0 ? '没有命中条目' : `命中 ${outcome.hits.length} 条`,
                        usedRerank: outcome.usedRerank,
                        exact: outcome.exact === true,
                        warnings: outcome.warnings,
                        hits: outcome.hits.map((hit) => ({
                            kb: hit.kb,
                            id: hit.note.id,
                            kind: hit.note.kind,
                            tags: hit.note.tags,
                            ts: hit.note.ts,
                            content: hit.note.content,
                            score: hit.score,
                        })),
                    });
                    return;
                }
                if (route === '/eval') {
                    const report = await runEval(ctx, config, { k: typeof body.k === 'number' ? body.k : 5, kbs: await searchKbs(), rerank: body.rerank !== false });
                    send(200, { ok: true, message: formatEvalReport(report), report });
                    return;
                }
                if (route === '/models') {
                    const target = modelTarget(body.target);
                    if (target === 'generation') {
                        const provider = typeof body.provider === 'string' ? body.provider.trim() : undefined;
                        const catalog = await generationCatalog(ctx, provider);
                        const count = provider ? catalog.models.length : catalog.providers.length;
                        send(200, { ok: true, target, ...catalog, message: count
                                ? `找到 ${count} 个${provider ? '模型' : '提供方'}`
                                : provider ? '提供方未返回模型列表，可手动填写模型 ID。' : '宿主未返回提供方列表，可手动填写。' });
                        return;
                    }
                    const { draft, key } = modelPreview(config, target, body);
                    const models = target === 'rerank'
                        ? await listRerankModels(ctx, draft, key)
                        : await listModels(ctx, draft, key);
                    send(200, {
                        ok: true,
                        message: models.length === 0
                            ? '网关没有返回模型列表（部分服务不提供 /models）；请手动填模型名'
                            : `找到 ${models.length} 个模型`,
                        models,
                        target,
                    });
                    return;
                }
                if (route === '/test') {
                    const target = modelTarget(body.target);
                    const { draft, key } = modelPreview(config, target, body);
                    const started = Date.now();
                    const probe = '知识库连接测试';
                    if (target === 'generation') {
                        if (body.draft)
                            checkGenerationPair(draft);
                        const outcome = await completeText(ctx, draft, { system: '只回复 OK。', prompt: probe, maxTokens: 24, purpose: 'kb-test' });
                        if (!outcome.text.trim())
                            throw new Error('生成模型返回空内容。');
                        send(200, { ok: true, message: `生成连接成功：${outcome.route.provider} / ${outcome.route.model}，${Date.now() - started}ms` });
                        return;
                    }
                    if (target === 'rerank') {
                        const hint = rerankUrlHint(draft);
                        if (hint)
                            throw new Error(hint);
                        if (!draft.rerankModel)
                            throw new Error('请填写重排模型 ID。');
                        const hits = await rerankDocuments(ctx, draft, probe, ['模型连接测试', '测试条目'], 1, undefined, key);
                        if (!hits?.length)
                            throw new Error('重排接口未返回可用结果，请检查协议和模型。');
                        send(200, { ok: true, message: `重排连接成功：${draft.rerankModel}，${Date.now() - started}ms` });
                        return;
                    }
                    if (!draft.embeddingModel)
                        throw new Error('请填写向量模型 ID。');
                    const { vectors } = await embedTexts(ctx, draft, [probe], undefined, key);
                    const ms = Date.now() - started;
                    const dim = vectors[0]?.length ?? 0;
                    send(200, {
                        ok: true,
                        message: `连接成功：${draft.embeddingModel} 返回 ${dim} 维向量，${ms}ms`,
                        result: { dim, ms, model: draft.embeddingModel, baseURL: draft.embeddingBaseURL },
                    });
                    return;
                }
                send(404, { ok: false, message: `未知动作：${route}` });
            }
            catch (error) {
                send(200, { ok: false, message: error instanceof Error ? error.message : String(error) });
            }
        },
    }), '@songwwwwwwwww/dsh-memory-workbench: panel api');
}
export const PANEL_API_PREFIX = PREFIX;
//# sourceMappingURL=panel.js.map