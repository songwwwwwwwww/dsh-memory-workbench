/**
 * 插件配置。所有字段都有默认值或可留空，顺序即设置表单的展示顺序。
 *
 * 两条硬规则：
 * 1. 密钥永远不写在配置里 —— 只写**环境变量名**，值由 ctx.credentials 解析；
 * 2. 个人路径（库根目录）不写进 bundle 默认值 —— 首次运行用 kb_library setup 落到运行时设置。
 */
import z from '@deepseek-ai/schemastery';
export const Config = z.object({
    // ── 存储 ────────────────────────────────────────────────
    storageRoot: z.string().description('知识库根目录。留空则用 kb_library setup 记录的位置，再退回 $DSH_HOME/kb；'
        + '每个库一个子目录（meta/notes/staging/vectors/meter）。'),
    globalKb: z.string().default('global')
        .description('总库名：放工具调用方式、约定与各项目用途。'),
    projectKbPrefix: z.string().default('proj-')
        .description('项目库前缀：后接项目根目录简称与稳定标识。'),
    projectKbAliases: z.dict(z.string()).default({})
        .description('把工作区绝对路径绑定到既有库名，例如 F:/workspace → proj-workspace。'),
    defaultKb: z.string().default('dsh')
        .description('兼容旧配置的兜底库名；正常按 globalKb / projectKbPrefix 选库。'),
    // ── embedding（OpenAI 兼容 /v1/embeddings）──────────────
    embeddingBaseURL: z.string().default('https://dashscope.aliyuncs.com/compatible-mode/v1')
        .description('embedding 端点前缀，不要带 /embeddings；走 OpenAI 兼容协议。'),
    embeddingModel: z.string().default('text-embedding-v4').description('embedding 模型名；多数 MaaS 网关兼容模式只认 text-embedding-v4 / v3。'),
    embeddingDim: z.number().step(1).min(16).max(8192)
        .description('向量维度；留空则首次写入时自动探测并固化到库元数据。'),
    embeddingApiKeyEnv: z.string().default('KB_EMBED_API_KEY')
        .description('embedding 密钥的凭据引用（环境变量名），不要填真实密钥。'),
    embeddingBatchSize: z.number().step(1).min(1).max(64).default(10).description('单次 embedding 请求的文本条数上限。'),
    // ── rerank ─────────────────────────────────────────────
    rerankBaseURL: z.string()
        .description('rerank 端点完整 URL；留空则不启用 rerank，仅用向量相似度排序。'),
    rerankModel: z.string().description('rerank 模型名，如 gte-rerank-v2。'),
    rerankApiKeyEnv: z.string().default('KB_RERANK_API_KEY')
        .description('rerank 自己的密钥引用（与 embedding 完全独立，不在 UI 显示，改这里请编辑设置文件）。'),
    rerankProtocol: z.union(['dashscope', 'cohere']).default('dashscope')
        .description('dashscope：input.query/documents + output.results；cohere/netes：query/documents + results。'),
    rerankTopN: z.number().step(1).min(1).max(50).default(8).description('rerank 后保留的候选数。'),
    // ── 生成模型（默认复用当前会话的 provider/model）─────────
    generationProvider: z.string()
        .description('生成模型 provider；留空则用当前会话默认模型（agentDefaultModel）。'),
    generationModel: z.string()
        .description('生成模型 id；留空则用当前会话默认模型。'),
    maxAnswerTokens: z.number().step(1).min(64).max(8192).default(1024).description('单次作答的 token 上限。'),
    // ── 入库与切块 ──────────────────────────────────────────
    chunkSize: z.number().step(1).min(200).max(8000).default(1200).description('长文档切块的字符数。'),
    chunkOverlap: z.number().step(1).min(0).max(2000).default(150).description('切块重叠字符数。'),
    // ── 自动提炼 ────────────────────────────────────────────
    autoApprove: z.boolean().default(false)
        .description('自动审批：仅对用户明确要求记住的原句，且模型置信度达到阈值时直接发布。'),
    autoApproveMinConfidence: z.number().step(0.05).min(0).max(1).default(0.7)
        .description('自动审批的置信度阈值（0-1）。'),
    autoRefine: z.boolean().default(true)
        .description('每轮对话收尾时自动把本轮要点提炼进待审区（staging）；关闭后只能手动 kb_remember。'),
    maxNotesPerTurn: z.number().step(1).min(1).max(5).default(3).description('单轮最多产出几条原子条目。'),
    minTurnChars: z.number().step(1).min(0).max(20000).default(120)
        .description('本轮文本少于这个字符数就跳过提炼，避免噪声。'),
    promptInjection: z.boolean().default(true)
        .description('往系统提示里注入「什么时候该用知识库」的提醒；关掉后 agent 不会被主动提示。'),
    promptText: z.string().default('')
        .description('整段替换内置的系统提示规则（留空用内置的 Read/Write/Guard 三段式）。动态事实仍会追加。'),
    promptAppend: z.string().default('')
        .description('追加到提示词末尾的自定义一句（例如团队约定），留空不追加。'),
    consent: z.boolean().default(false)
        .description('是否已同意「会话内容会发送给 embedding/生成 API」；也可用 kb_library consent 记录。'),
    // ── 网络 ───────────────────────────────────────────────
    timeoutMs: z.number().step(1).min(1000).max(300000).default(60000).description('单次外部 HTTP 请求超时（毫秒）。'),
});
//# sourceMappingURL=config.js.map