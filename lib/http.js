import { bumpMeter } from './store.js';
export class KbError extends Error {
    constructor(message) {
        super(message);
        this.name = 'KbError';
    }
}
/** 取 service；宿主未挂载时返回 undefined 而不是抛错。 */
function service(ctx, name) {
    try {
        return ctx.get?.(name);
    }
    catch {
        return undefined;
    }
}
/**
 * 密钥解析：ctx.credentials 优先（加密存储 + 引用解析），其次进程环境变量。
 * CredentialRef 在运行时就是 POSIX 环境变量名，所以这里直接传字符串。
 */
export async function resolveKey(ctx, envName, label) {
    const name = envName?.trim();
    if (!name) {
        throw new KbError(`${label} 未配置密钥引用：请在配置里填 ${label} 的 apiKeyEnv（环境变量名）`);
    }
    const credentials = service(ctx, 'credentials');
    if (credentials?.resolve) {
        try {
            const resolved = await credentials.resolve(name);
            if (resolved?.value)
                return resolved.value;
        }
        catch {
            // 引用语法非法或提供方不可用时，退回环境变量
        }
    }
    const fromEnv = process.env[name];
    if (fromEnv && fromEnv.trim() !== '')
        return fromEnv.trim();
    throw new KbError(`${label} 的密钥不可用：凭据引用 ${name} 未解析到值。`
        + `把它写进 DSH 的凭据存储（或运行环境变量 ${name}）后重试。`);
}
async function httpJson(url, init, timeoutMs, label) {
    const secret = new Headers(init.headers).get('authorization')?.replace(/^Bearer\s+/i, '');
    const redact = (value) => secret ? value.replaceAll(secret, '[redacted]') : value;
    let response;
    try {
        response = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
    }
    catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        throw new KbError(`${label} 请求失败（${url}）：${redact(reason)}`);
    }
    const text = await response.text();
    if (!response.ok) {
        const safe = redact(text);
        const snippet = safe.length > 400 ? `${safe.slice(0, 400)}…` : safe;
        throw new KbError(`${label} 返回 HTTP ${response.status}（${url}）：${snippet}`);
    }
    try {
        return JSON.parse(text);
    }
    catch {
        throw new KbError(`${label} 返回的不是 JSON（${url}）：${redact(text).slice(0, 200)}`);
    }
}
function joinUrl(base, suffix) {
    return `${base.replace(/\/+$/, '')}${suffix}`;
}
/** 归一化：容忍用户把完整端点（…/compatible-mode/v1/embeddings）粘进 baseURL。 */
export function normalizeEmbeddingBase(base) {
    let value = (base ?? '').trim().replace(/\/+$/, '');
    value = value.replace(/\/embeddings$/i, '');
    return value.replace(/\/+$/, '');
}
/** OpenAI 兼容 embedding 模型名的常见候选，按厂商各异；报错时给人提示而不是干瞪两眼。 */
const EMBEDDING_MODEL_HINTS = [
    'text-embedding-v4 / text-embedding-v3（阿里云百炼、千问AI平台等 MaaS 网关的兼容模式）',
    'qwen3.7-text-embedding（仅阿里云百炼 dashscope.aliyuncs.com 的合规模型名）',
    'bge-m3 / nomic-embed-text（自建 Ollama 或 OpenAI 兼容网关）',
];
function embeddingHint(message) {
    const lower = message.toLowerCase();
    if (lower.includes('url error') || lower.includes('model not') || lower.includes('model_not') || lower.includes('invalid model')) {
        return `\n可能原因：网关不认这个模型名。该网关兼容模式常见可用：\n  · ${EMBEDDING_MODEL_HINTS.join('\n  · ')}`;
    }
    if (lower.includes('401') || lower.includes('unauthorized') || lower.includes('api-key')) {
        return '\n可能原因：密钥无效或未生效。检查凭据名与网关控制台里的 key。';
    }
    if (lower.includes('batch')) {
        return '\n可能原因：单次批量太大。多数网关单请求上限 10 条，把 embeddingBatchSize 调到 ≤10。';
    }
    return '';
}
/**
 * 批量取向量。逐批校验维度一致，第一次调用即可确定库维度。
 * @param meterDir 记账落点（库目录）；传 undefined 则不记。
 */
export async function embedTexts(ctx, config, texts, meterDir, draftKey) {
    if (texts.length === 0)
        return { vectors: [], tokens: 0 };
    const key = draftKey ?? await resolveKey(ctx, config.embeddingApiKeyEnv, 'embedding');
    const batchSize = Math.max(1, config.embeddingBatchSize ?? 16);
    const vectors = [];
    let tokens = 0;
    const endpoint = `${normalizeEmbeddingBase(config.embeddingBaseURL)}/embeddings`;
    for (let start = 0; start < texts.length; start += batchSize) {
        const batch = texts.slice(start, start + batchSize);
        let data;
        try {
            data = await httpJson(endpoint, {
                method: 'POST',
                headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
                body: JSON.stringify({ model: config.embeddingModel, input: batch, encoding_format: 'float' }),
            }, config.timeoutMs, 'embedding');
        }
        catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            throw new KbError(`${message}${embeddingHint(message)}\n实际请求：POST ${endpoint} · model=${config.embeddingModel} · batch=${batch.length}`);
        }
        const rows = data.data ?? [];
        if (rows.length !== batch.length) {
            throw new KbError(`embedding 返回条数不符：期望 ${batch.length}，实得 ${rows.length}（模型 ${config.embeddingModel}）`);
        }
        const indexed = rows.some((row) => row.index !== undefined);
        const ordered = indexed ? [...rows].sort((a, b) => (a.index ?? -1) - (b.index ?? -1)) : rows;
        for (const [index, row] of ordered.entries()) {
            if (indexed && row.index !== index)
                throw new KbError('embedding 响应的条目序号不完整。');
            if (!Array.isArray(row.embedding) || row.embedding.length === 0 ||
                row.embedding.some((value) => typeof value !== 'number' || !Number.isFinite(Math.fround(value))) ||
                row.embedding.every((value) => Math.fround(value) === 0)) {
                throw new KbError(`embedding 返回了无效向量（模型 ${config.embeddingModel}）`);
            }
            vectors.push(row.embedding);
        }
        const batchTokens = data.usage?.total_tokens ?? data.usage?.prompt_tokens ?? 0;
        tokens += batchTokens;
        if (meterDir) {
            await bumpMeter(meterDir, { embedCalls: 1, embedTexts: batch.length, embedTokens: batchTokens });
        }
    }
    const dim = vectors[0]?.length ?? 0;
    if (config.embeddingDim && dim !== config.embeddingDim) {
        throw new KbError(`embedding 维度不符：配置 ${config.embeddingDim}，实际 ${dim}（模型 ${config.embeddingModel}）`);
    }
    for (const vector of vectors) {
        if (vector.length !== dim)
            throw new KbError('embedding 批次之间维度不一致，请检查模型或网关');
    }
    return { vectors, tokens };
}
/**
 * rerank 端点解析。两条防呆：
 * · 兼容模式 base（…/compatible-mode/v1）**不是** rerank 端点，直接返回空让调用方给提示，
 *   而不是拼出 …/compatible-mode/v1/rerank 去撞 404；
 * · 看起来已经是完整端点（路径里含 rerank）就原样用。
 */
function autoRerankUrl(config) {
    const base = config.rerankBaseURL?.trim() ?? '';
    if (base === '')
        return '';
    if (/rerank/i.test(base))
        return base;
    if (/compatible-mode|\/v1\/?$/i.test(base))
        return '';
    return joinUrl(base, '/rerank');
}
/** 给「地址填错」这种最常见故障一句能照着改的提示。 */
export function rerankUrlHint(config) {
    const base = config.rerankBaseURL?.trim() ?? '';
    if (base === '')
        return '';
    if (/compatible-mode/i.test(base)) {
        return '重排地址填的是兼容模式 base（…/compatible-mode/v1），它没有 /rerank 路径。'
            + '应填完整的 rerank 端点，例如 …/api/v1/services/rerank/text-rerank/text-rerank。';
    }
    return '';
}
/**
 * 精排。未配置端点或协议不识别时返回 undefined，让调用方退回向量排序（而不是整次检索失败）。
 */
export async function rerankDocuments(ctx, config, query, documents, topN, meterDir, draftKey) {
    const url = autoRerankUrl(config);
    if (url === '' || !config.rerankModel || documents.length === 0)
        return undefined;
    // rerank 与 embedding 的密钥完全独立：不再回退到 embedding 的 key
    const key = draftKey ?? await resolveKey(ctx, config.rerankApiKeyEnv, 'rerank');
    const protocol = config.rerankProtocol ?? 'dashscope';
    const body = protocol === 'cohere'
        ? { model: config.rerankModel, query, documents, top_n: Math.min(topN, documents.length) }
        : {
            model: config.rerankModel,
            input: { query, documents },
            parameters: { return_documents: false, top_n: Math.min(topN, documents.length) },
        };
    const data = await httpJson(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
        body: JSON.stringify(body),
    }, config.timeoutMs, 'rerank');
    if (meterDir)
        await bumpMeter(meterDir, { rerankCalls: 1, rerankDocs: documents.length });
    const rows = data.output?.results ?? data.results;
    if (!Array.isArray(rows))
        return undefined;
    const hits = new Map();
    for (const row of rows) {
        const index = typeof row.index === 'number' ? row.index : -1;
        const score = typeof row.relevance_score === 'number'
            ? row.relevance_score
            : typeof row.score === 'number' ? row.score : 0;
        if (!Number.isInteger(index) || index < 0 || index >= documents.length || !Number.isFinite(score))
            continue;
        const previous = hits.get(index);
        if (!previous || score > previous.score)
            hits.set(index, { index, score });
    }
    if (hits.size === 0)
        return undefined;
    return [...hits.values()].sort((a, b) => b.score - a.score).slice(0, Math.max(1, topN));
}
/**
 * 列出 embedding 端点下可用的模型名。用来把「模型名猜错」变成「下拉选」。
 * @returns 去重后的模型 id 列表（网关不返回时抛错，由调用方展示原文）
 */
export async function listModels(ctx, config, draftKey) {
    const key = draftKey ?? await resolveKey(ctx, config.embeddingApiKeyEnv, 'embedding');
    const url = `${normalizeEmbeddingBase(config.embeddingBaseURL)}/models`;
    const data = await httpJson(url, { method: 'GET', headers: { authorization: `Bearer ${key}` } }, config.timeoutMs, 'models');
    const rows = [...(data.data ?? []), ...(data.models ?? [])];
    const ids = rows
        .map((row) => (typeof row === 'string' ? row : row?.id))
        .filter((id) => typeof id === 'string' && id.trim() !== '');
    return [...new Set(ids)].sort((a, b) => a.localeCompare(b));
}
/** rerank 端点下的模型名（部分网关不提供 /models，失败即返回空数组）。 */
export async function listRerankModels(ctx, config, draftKey) {
    const base = (config.rerankBaseURL ?? '').trim();
    if (base === '')
        return [];
    // DashScope 原生精排端点无模型目录，保留手工输入与直接测试。
    if (config.rerankProtocol !== 'cohere' && /\/api\/v1\/services\/rerank\//i.test(base))
        return [];
    const key = draftKey ?? await resolveKey(ctx, config.rerankApiKeyEnv, 'rerank');
    const probe = base.replace(/\/+$/, '').replace(/\/rerank$/i, '') + '/models';
    try {
        const data = await httpJson(probe, { method: 'GET', headers: { authorization: `Bearer ${key}` } }, config.timeoutMs, 'rerank models');
        const rows = [...(data.data ?? []), ...(data.models ?? [])];
        return [...new Set(rows
                .map((row) => (typeof row === 'string' ? row : row?.id))
                .filter((id) => typeof id === 'string' && id.trim() !== ''))];
    }
    catch {
        return [];
    }
}
export async function generationCatalog(ctx, provider) {
    const llm = service(ctx, 'llm');
    const listed = llm?.listProviders?.() ?? [];
    const providers = listed.filter((row) => typeof row?.id === 'string').map((row) => ({
        id: row.id, name: typeof row.name === 'string' ? row.name : row.id,
    }));
    const fallback = resolveRoute(ctx, {});
    if (!provider || typeof llm?.listModels !== 'function' || !providers.some((row) => row.id === provider)) {
        return { providers, models: [], fallback };
    }
    const rows = await llm.listModels(provider);
    const models = [...new Set(rows.map((row) => row.id).filter((id) => typeof id === 'string' && id.trim() !== ''))];
    return { providers, models, fallback };
}
/** 生成路由：配置优先，否则读当前会话默认模型。 */
export function resolveRoute(ctx, config) {
    const provider = config.generationProvider?.trim();
    const model = config.generationModel?.trim();
    if (provider && model)
        return { provider, model, source: 'config' };
    const host = service(ctx, 'agentDefaultModel')?.currentSelection?.();
    if (host?.provider && host?.model) {
        if (provider && provider !== host.provider)
            return undefined;
        return { provider: provider || host.provider, model: model || host.model, source: 'host' };
    }
    return undefined;
}
/**
 * 一次非流式补全：宿主只提供流式 API，这里自己消费 StreamChunk 拼文本。
 * chunk 形状见 @deepseek-ai/dsh-llm 的 StreamChunk：text-delta / usage / finish。
 */
export async function completeText(ctx, config, options) {
    const llm = service(ctx, 'llm');
    if (!llm?.stream)
        throw new KbError('宿主没有可用的 llm 服务，无法生成答案（请检查 DSH 版本或配置 generationProvider/Model）');
    const route = resolveRoute(ctx, config);
    if (!route) {
        throw new KbError('没有可用的生成模型：请设置 generationProvider + generationModel，并在设置里配好该 provider');
    }
    const messages = [{ role: 'user', content: [{ type: 'text', text: options.prompt }] }];
    let text = '';
    let finishKind;
    let inputTokens = 0;
    let outputTokens = 0;
    const stream = llm.stream({
        provider: route.provider,
        model: route.model,
        messages,
        system: options.system,
        maxTokens: options.maxTokens ?? config.maxAnswerTokens,
        temperature: 0.2,
        purpose: options.purpose,
        signal: AbortSignal.timeout(Math.max(config.timeoutMs, 120000)),
    });
    for await (const chunk of stream) {
        if (!chunk || typeof chunk !== 'object')
            continue;
        if (chunk.type === 'text-delta' && typeof chunk.text === 'string')
            text += chunk.text;
        else if (chunk.type === 'finish')
            finishKind = chunk.reason?.kind;
        else if (chunk.type === 'usage' && chunk.usage) {
            inputTokens = chunk.usage.inputTokens ?? 0;
            outputTokens = chunk.usage.outputTokens ?? 0;
        }
    }
    if (finishKind !== undefined && finishKind !== 'stop') {
        throw new KbError(`生成未正常结束：${finishKind}`);
    }
    if (options.meterDir) {
        await bumpMeter(options.meterDir, { llmCalls: 1, llmPromptTokens: inputTokens, llmCompletionTokens: outputTokens });
    }
    return { text, route, inputTokens, outputTokens };
}
//# sourceMappingURL=http.js.map