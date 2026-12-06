/**
 * 4 个工具：kb_remember / kb_search / kb_ask / kb_library。
 *
 * 描述写得克制而具体 —— 模型靠 description 决定调不调、调哪个参数，
 * 这里不写「你可以随便试试」这类会诱发滥调的措辞。
 */
import { readFile, stat } from 'node:fs/promises';
import { defineTool } from '@deepseek-ai/dsh-tools';
import * as KB from './kb.js';
import * as S from './store.js';
import { addEvalCase, bootstrapEval, formatEvalReport, runEval } from './eval.js';
/**
 * 工具结果渲染。**签名必须是 (args, value)**：宿主按 `render(exec.arguments, value)`
 * 调用（pipeline.ts:632）。写成单参会把参数对象当结果，界面上恒为 "[object Object]"。
 */
function renderText(_args, value) {
    const text = typeof value === 'string' ? value : JSON.stringify(value, null, 2);
    return [{ type: 'text', text: text ?? '' }];
}
const LIBRARY_ACTIONS = [
    'get', 'list', 'stats', 'promote', 'reject', 'ingest', 'reindex', 'delete', 'consent', 'setup',
    'eval', 'eval_add', 'eval_bootstrap',
];
export function registerTools(deps) {
    const { ctx, getConfig } = deps;
    const config = () => getConfig();
    /** 会话工作目录 → 决定当前项目库 */
    const cwdOf = (exec) => {
        try {
            return exec?.agent?.session?.header?.cwd;
        }
        catch {
            return undefined;
        }
    };
    const tool = (name, description, parameters, execute) => {
        ctx.effect(() => ctx.tools.register(defineTool({
            name,
            description,
            parameters,
            output: { schema: { type: 'string' }, render: renderText },
            execute,
        })), `@songwwwwwwwww/dsh-memory-workbench: ${name}`);
    };
    // ── 写入 ──────────────────────────────────────────────────────────────
    tool('kb_remember', '把一个可复用的结论写进知识库。默认进「待审区」（不建向量、不花钱，需 promote 后才可检索）；'
        + 'publish:true 则直接进主库并立即可检索。一条只写一个结论，不要塞整段对话。', {
        content: { type: 'string', required: true, description: '结论正文：一条可独立读懂的原子结论，一到三句话。' },
        kb: { type: 'string', description: '库名；缺省用默认库。' },
        kind: { type: 'string', enum: [...S.KINDS], description: '类型：fact 事实 / decision 决定 / warning 坑 / idea 想法 / howto 做法 / note 杂记。' },
        tags: { type: 'array', items: { type: 'string' }, description: '检索关键词 2-5 个，如 ["dsh","插件","构建"]。' },
        publish: { type: 'boolean', description: 'true = 直接进主库并建向量（立即能被 kb_search 检索到）。' },
        replaceId: { type: 'string', description: '要取代的旧条目 id：新条目写入时把旧结论移除，避免同一事实堆积多个版本（先 kb_search 拿到 id）。' },
        confidence: { type: 'number', description: '0-1，对这条结论的把握；缺省不记。' },
    }, async (args, exec) => KB.remember(ctx, config(), {
        content: args.content,
        kb: args.kb ?? KB.selectKbs(config(), cwdOf(exec)).writeKb,
        kind: args.kind,
        tags: args.tags,
        publish: args.publish === true,
        replaceId: args.replaceId,
        confidence: args.confidence,
        source: { origin: 'manual' },
    }));
    // ── 召回 ──────────────────────────────────────────────────────────────
    tool('kb_search', '在知识库里按语义召回相关条目（embedding 召回 → rerank 精排），返回片段、分数与来源 id。'
        + '路径、命令、错误码可用 exact:true 本地字面匹配；用 kb_library get 读命中条目全文。', {
        query: { type: 'string', required: true, description: '想找什么，用自然语言描述，不要只给关键词。' },
        kbs: { type: 'array', items: { type: 'string' }, description: '要搜的库名列表；缺省搜当前项目库和总库。' },
        k: { type: 'number', description: '返回条数，缺省 5，最大 20。' },
        rerank: { type: 'boolean', description: 'false = 跳过 rerank，只用向量相似度（更快更省）。' },
        exact: { type: 'boolean', description: 'true = 本地查找字面子串（忽略大小写，不调用模型）。' },
    }, async (args, exec) => KB.formatHits(await KB.search(ctx, config(), {
        query: args.query,
        kbs: args.kbs && args.kbs.length > 0 ? args.kbs : KB.selectKbs(config(), cwdOf(exec)).readKbs,
        k: args.k,
        rerank: args.rerank,
        exact: args.exact === true,
    })));
    // ── 作答 ──────────────────────────────────────────────────────────────
    tool('kb_ask', '检索知识库并直接给出带引用的答案（检索 → rerank → 生成模型作答）。'
        + '资料不足时会明确说「没有足够信息」，不会编。适合「根据我的记录回答我」这类提问。', {
        question: { type: 'string', required: true, description: '要回答的问题。' },
        kbs: { type: 'array', items: { type: 'string' }, description: '要检索的库名列表；缺省默认库。' },
        k: { type: 'number', description: '喂给生成模型的资料条数，缺省 6。' },
        maxTokens: { type: 'number', description: '答案 token 上限；缺省用配置值。' },
        rerank: { type: 'boolean', description: 'false = 跳过 rerank。' },
    }, async (args, exec) => KB.ask(ctx, config(), {
        question: args.question,
        kbs: args.kbs && args.kbs.length > 0 ? args.kbs : KB.selectKbs(config(), cwdOf(exec)).readKbs,
        k: args.k,
        rerank: args.rerank,
        maxTokens: args.maxTokens,
    }));
    // ── 管理与摄取 ────────────────────────────────────────────────────────
    tool('kb_library', '读取已发布条目全文（get），或管理知识库：看库列表/统计、审阅待审条目、丢弃、导入长文档、重建索引、归档库、'
        + '记录出站同意、指定存储位置。查询与写入请用 kb_search / kb_ask / kb_remember。', {
        action: { type: 'string', required: true, enum: [...LIBRARY_ACTIONS], description: '要执行的动作。' },
        kb: { type: 'string', description: '目标库名；缺省默认库（list/stats 时省略即看全部）。' },
        id: { type: 'string', description: 'get 时的已发布条目 ID，和 kb 一起从检索命中里取得。' },
        ids: { type: 'array', items: { type: 'string' }, description: 'promote/reject 时精确指定待审条目 id；省略 = 全部。' },
        all: { type: 'boolean', description: 'promote/reject 时处理全部待审条目。' },
        content: { type: 'string', description: 'ingest 时的正文（长文档会自动切块）；与 path 二选一。' },
        path: { type: 'string', description: 'ingest 时的本地文件路径（.md/.txt/.json 等文本，≤2MB）。' },
        title: { type: 'string', description: 'ingest 时的资料标题，会写进条目头部便于溯源。' },
        tags: { type: 'array', items: { type: 'string' }, description: 'ingest 时给所有切块打的标签。' },
        kind: { type: 'string', enum: [...S.KINDS], description: 'ingest 时的条目类型，缺省 fact。' },
        storageRoot: { type: 'string', description: 'setup 时的库根目录（如 D:/knowledge-base）。' },
        confirm: { type: 'boolean', description: '用户明确要求归档整库时，delete 才可传 true。' },
        query: { type: 'string', description: 'eval_add 时的问题文本（用户真会问的那种）。' },
        expect: { type: 'array', items: { type: 'string' }, description: 'eval_add 时期望命中的 note id 列表（任一命中即算对）。' },
        limit: { type: 'number', description: 'eval_bootstrap 时用多少条笔记生成用例，缺省 20。' },
        k: { type: 'number', description: 'eval 时看前 k 条，缺省 5。' },
        rerank: { type: 'boolean', description: 'eval 时传 false 可对照纯向量排序。' },
    }, async (args, exec) => {
        const cfg = config();
        const selection = KB.selectKbs(cfg, cwdOf(exec), typeof args.kb === 'string' && args.kb.trim() !== '' ? args.kb : undefined);
        switch (args.action) {
            case 'get': {
                if (typeof args.kb !== 'string' || !args.kb.trim() || typeof args.id !== 'string' || !args.id.trim()) {
                    return '请同时提供 kb 和 id，例如从 [global/条目ID] 取得。';
                }
                return KB.readNote(cfg, args.kb, args.id);
            }
            case 'consent': {
                await S.writeRuntimeSettings({ consent: { at: Date.now(), version: 1 } });
                return '已记录同意：会话内容会发送给你配置的 embedding / 生成 API。用 autoRefine:false 可单独关闭自动提炼。';
            }
            case 'setup': {
                const root = String(args.storageRoot ?? '').trim();
                if (root === '')
                    return '请提供 storageRoot，例如 D:/knowledge-base';
                await S.writeRuntimeSettings({ storageRoot: root });
                const resolved = await S.resolveStorageRoot(cfg.storageRoot);
                return `存储根已设为 ${resolved.root}（来源：运行时设置）。之后每个库是它下面的一个子目录。`;
            }
            case 'list': {
                const { store, libraries } = await KB.listLibraries(cfg);
                if (libraries.length === 0) {
                    return `存储根 ${store.root} 下还没有库。先 kb_remember 一条，或用 kb_library({action:"ingest"}) 导入资料。`;
                }
                const lines = libraries.map((item) => `- ${item.name}: 主库 ${item.notes} / 待审 ${item.staged} / 维度 ${item.dimension || '—'} / 模型 ${item.embeddingModel ?? '—'}`);
                return [`存储根：${store.root}`, ...lines].join('\n');
            }
            case 'stats': {
                const text = await KB.stats(cfg, args.kb);
                const pending = deps.pendingJobs?.() ?? 0;
                return pending > 0 ? `${text}\n\n（后台还有 ${pending} 个提炼任务在排队）` : text;
            }
            case 'promote':
                return KB.promote(ctx, cfg, { kb: args.kb ?? selection.writeKb, ids: args.ids, all: args.all });
            case 'reject':
                return KB.reject(cfg, { kb: args.kb ?? selection.writeKb, ids: args.ids, all: args.all });
            case 'reindex':
                return KB.reindex(ctx, cfg, args.kb);
            case 'delete':
                if (typeof args.kb !== 'string' || !args.kb.trim())
                    return '归档整库请显式指定 kb。';
                return KB.dropLibrary(cfg, args.kb, args.confirm === true);
            case 'eval': {
                const report = await runEval(ctx, cfg, { k: args.k, kbs: selection.readKbs, rerank: args.rerank });
                return formatEvalReport(report);
            }
            case 'eval_add': {
                const store = await KB.storeContext(cfg);
                const item = await addEvalCase(store.root, {
                    query: String(args.query ?? ''),
                    expect: Array.isArray(args.expect) ? args.expect.map(String) : [],
                });
                return `已加入评估集：${item.id}\n问题：${item.query}\n期望命中：${item.expect.join(', ')}`;
            }
            case 'eval_bootstrap': {
                const result = await bootstrapEval(ctx, cfg, typeof args.limit === 'number' ? args.limit : 20);
                return `已用模型生成用例：新增 ${result.added} 条${result.skipped > 0 ? `，跳过 ${result.skipped} 条` : ''}。用 kb_library({action:"eval"}) 跑分。`;
            }
            case 'ingest': {
                let text = typeof args.content === 'string' ? args.content : '';
                let title = typeof args.title === 'string' ? args.title : undefined;
                const file = typeof args.path === 'string' ? args.path.trim() : '';
                if (file !== '') {
                    const info = await stat(file);
                    if (!info.isFile())
                        return `不是文件：${file}`;
                    if (info.size > 2 * 1024 * 1024)
                        return `文件太大（${Math.round(info.size / 1024)}KB），请先拆分（上限 2MB）。`;
                    text = await readFile(file, 'utf8');
                    if (title === undefined)
                        title = file.split(/[\\/]/).pop();
                }
                if (text.trim() === '')
                    return '请提供 content 或 path。';
                return KB.ingest(ctx, cfg, { text, title, file: file || undefined, tags: args.tags, kind: args.kind, kb: args.kb ?? selection.writeKb });
            }
            default:
                return `未知 action：${String(args.action)}（可用：${LIBRARY_ACTIONS.join(' / ')}）`;
        }
    });
}
//# sourceMappingURL=tools.js.map