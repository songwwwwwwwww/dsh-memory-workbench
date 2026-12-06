# 记忆工作台 · dsh-memory-workbench

[English](README.md) · [版本下载](https://github.com/songwwwwwwwww/dsh-memory-workbench/releases)

记忆工作台是 DeepSeek Harness（DSH）的跨会话记忆库。按项目保存决策、软件使用步骤和排障经验，让 Agent 在需要时主动查库。整页工作台和侧栏都可以搜索、浏览和审核记忆。

![记忆工作台从待审、索引到引用作答的流程](docs/preview.svg)

- **检索和引用**支持语义检索、本机字面匹配及可选重排。`kb_ask` 会在答案中附上来源条目 ID。
- **记忆审核**支持把符合条件的对话轮次提炼为待审条目，审核后再发布。提炼调用可能产生模型服务费用。
- **分库管理**支持项目库和总库，便于区分项目经验与通用流程。

## 安装

需要 DeepSeek Harness 0.2.2-rc.5 或更新版本。下载 [v0.8.0 安装包](https://github.com/songwwwwwwwww/dsh-memory-workbench/releases/download/v0.8.0/songwwwwwwwww-dsh-memory-workbench-0.8.0.tgz)，在下载目录运行以下命令。

```sh
dsh plugin --profile desktop add ./songwwwwwwwww-dsh-memory-workbench-0.8.0.tgz
```

把 `desktop` 换成实际使用的 profile 名称，重新加载 DSH，然后打开「记忆工作台」。从 `@dsh-external/dsh-kb-local` 升级时，先在目标 profile 移除旧插件，再安装记忆工作台。已有记忆目录和 `kb_*` 工具名称可继续使用。

## 首次配置

1. 在「记忆工作台 → 设置」选择库根目录，默认使用 `$DSH_HOME/kb`。
2. 需要语义检索或生成时，点击「同意模型调用」。
3. 在「设置」选择并测试所需模型，然后保存。

| 模型 | 配置方法 |
| --- | --- |
| 向量模型 | 填写 OpenAI 兼容服务地址和密钥。点「列出模型」选择候选项，也可手填模型 ID。 |
| 重排模型 | 按需启用，填写协议、地址和独立密钥，再选择或手填模型 ID。 |
| 生成模型 | 跟随 DSH 默认模型，或指定 DSH 中已配置的提供方和模型。 |

字面检索和读取已发布条目在本机完成。获得同意后，语义检索、发布和自动提炼会按需向配置的模型服务发送文本。可在设置里关闭自动提炼。更改向量地址或模型后，为受影响的库重建索引。

Agent 工具包括 `kb_search`（查找）、`kb_remember`（保存）、`kb_ask`（引用作答）和 `kb_library`（管理）。

## 整页和侧边栏

- **检索**：打开知识库即进入检索，支持语义、字面匹配及按库筛选。回车搜索，命中后可展开全文。召回评估独立运行。
- **目录**：按总库和项目库分组，可直接检索某个库或在文件管理器中打开。
- **待审**：默认打开有待审条目的库，可切换到其他库。页面显示最近 30 条，支持单条和批量操作，全部丢弃前会显示确认。
- **设置**：模型、目录和凭据在独立视图里配置。未同意模型调用时仍可使用字面匹配。

右栏提供同一套待审和目录入口。面板通过 Host 的 `/@songwwwwwwwww/dsh-memory-workbench/api` 路由读取和更新状态。

## 面板里改配置（不用改 YAML）

左栏「记忆工作台」→「设置」：

- **向量模型**：填写地址和密钥，点「列出模型」后选候选项，也可以手填模型 ID。测试通过后再保存。
- **重排模型**：按需启用，填写协议、地址和独立密钥。有模型目录的网关可选候选，百炼原生端点可填入示例并直接测试。
- **生成模型**：默认跟随 DSH。需要独立模型时，在 DSH 提供方和模型中选择，或手填两个 ID。
- **测试连接**：三个模型分开测试，使用面板里当前填写的值。草稿地址换域名后，需要填写该服务的密钥。保存后如果向量地址或模型改变，为已有库重建索引。
- **自动审批**：用户以「请记住：…」或「Remember: …」明确提供的原句，经模型原样提取且达到阈值后可直接发布。其他自动提炼内容进入待审区。

### 向量与重排完全独立

`embeddingBaseURL` / `embeddingModel` / `embeddingApiKeyEnv` 与
`rerankBaseURL` / `rerankModel` / `rerankApiKeyEnv` 是三对独立配置，
**重排不再复用向量的密钥**（早期版本会兜底，已去掉）。两套密钥分别写入
凭据 `KB_EMBED_API_KEY` 与 `KB_RERANK_API_KEY`（默认引用名）。

### 主动提醒 agent 用知识库

插件会通过官方 `ctx.systemPrompt.section()` 往系统提示里注入一段「什么时候该用知识库」：

- 需要历史决策、约定、配置或踩坑经验时用 `kb_search`；从现行代码和当前会话核实；
- 用户问软件、命令行工具或插件怎么用时，主动用「名称 + 要完成的操作」查库。涉及参数、配置或操作流程时核对当前版本，没查到相关记录就查当前帮助或文档；
- 可复用结论用 `kb_remember` 记一条原子条目，默认待审；
- 未同意出站时，仍可字面查找和读全文；语义检索与模型调用需先取得同意；
- 自动提炼/自动审批的状态（阈值、是否直达主库）会写进文案，行为与配置一致。

面板里可关（`promptInjection`），也能追加一句团队约定（`promptAppend`）。注入位置 `order 2300`，排在 web 工具之后。

### 凭据引用名只能改文件

界面**不显示**引用名，只显示「已配置 / 未配置」——引用名属于部署配置，改法：

```jsonc
// $DSH_HOME/kb/settings.json
{
  "version": 1,
  "storageRoot": "D:/knowledge-base",
  "config": {
    "embeddingApiKeyEnv": "MY_EMBED_KEY",
    "rerankApiKeyEnv": "MY_RERANK_KEY"
  }
}
```

改完重启 DSH 生效；面板改的其它配置是热生效，唯独引用名在插件激活时读取。

保存后**热生效、不用重启**：值写进 `$DSH_HOME/kb/settings.json` 的 `config` 覆盖层，
它优先于 bundle 里的 `cordis.patch.yml` 默认值。**密钥例外**——只写 `ctx.credentials`
（加密存储），配置文件与任何响应里都不会出现密钥，面板只显示「已配置 / 未配置」。

### 页面结构：基础设置 / 详细设置

设置随宿主明暗主题显示，窄界面会改成上下排列。切换视图会保留当前设置草稿。

- **基础设置**：库根目录（带「选择…」调系统目录选择器、「打开」定位）、向量地址/模型/密钥、「列出模型」、重排地址/模型/密钥/协议、生成 provider 与模型；「测试连接」当场回维度与耗时。
- **详细设置**：切片大小/重叠、向量批量、精排条数、作答 token 上限、提炼最小字数、单轮最多条目、请求超时、自动提炼、自动审批与阈值、提示词注入——每项都带一行注释和「默认 X」（默认值取自插件 schema，不在 UI 里另写一份）。

### 库目录可一键跳转

库列表每行右侧有「跳转」，列表顶部的「打开存储目录」定位存储根。文件管理器和目录选择器通过 DSH 宿主接口打开。

### 分库：总库 + 项目库

两级，**不用手动指定库**，按会话工作目录自动选：

| | 总库 `global` | 项目库 `proj-<简称>-<稳定标识>` |
| --- | --- | --- |
| 放什么 | 工具调用方式、约定、各项目大概用途 | 该项目的决策、坑、进度 |
| 写入 | 显式 `kb_remember({ kb: "global" })` | 默认（自动提炼也写这里） |
| 检索 | 总是参与 | 有项目库时与总库一起搜，项目优先 |

默认从规范化路径确定项目，Git 子目录和 worktree 按共同仓库根目录归库。普通目录作为独立工作区。显式提供 `kb` 时只用该库。已有旧库可在 `settings.json` 的 `config.projectKbAliases` 绑定到工作区绝对路径，例如 `{"F:/MyProject":"proj-myproject"}`。

面板里库列表按「总库 / 项目库 / 其它」分组显示；`proj-` 前缀之外的旧库归到「其它」，可清空或迁移。

### 取代旧结论（replaceId）

同一事实变了，不要堆第二个版本：

```
kb_remember({ content: "新结论…", publish: true, replaceId: "旧条目 id" })
```

待审替换在审核并成功建向量后生效，期间旧条目仍可检索。发布的新条目保留 `supersedes: { id, ts }`。目标已经被另一条替换时，冲突条目留在待审区。

### 召回评估集

判断「改切片 / 换模型 / 开精排」是变好还是变坏，靠固定用例跑分。用例存 `<存储根>/eval.json`（跟库走）。

```
kb_library({ action: "eval_bootstrap", limit: 20 })   # 让模型按笔记生成问题（期望命中=该笔记）
kb_library({ action: "eval_add", query: "…", expect: ["note-id"] })
kb_library({ action: "eval" })                        # 跑分
```

报告给出 **top-1 命中率、MRR、recall@k**、是否用了 rerank、总耗时，以及逐条未命中清单。整页「检索」里的「召回评估」可独立运行。

工具评估沿用会话的检索范围，可传 `kb` 限定单库。面板沿用面板检索范围。传 `rerank:false` 可对照纯向量检索。

一条用例的 `expect` 可以有多个 id，取**最佳命中**计算名次。`recall@k` 是当前范围内有效目标 ID 在前 k 里的比例。目标缺失或不在范围内会单列，用例没有可用目标时跳过计分。

> `eval_bootstrap` 生成的问题是由笔记内容反推的，天然偏简单，适合**回归**（防止改动把已知能力弄坏）；要衡量能力上限，得用真实用户问题——尤其把 `eval` 报告里的未命中条目补成用例。

## 配置

| 键 | 默认 | 说明 |
| --- | --- | --- |
| `storageRoot` | `$DSH_HOME/kb` | 库根目录 |
| `defaultKb` | `dsh` | 不指定 kb 时用哪个库 |
| `embeddingBaseURL` | `https://dashscope.aliyuncs.com/compatible-mode/v1` | 不要带 `/embeddings` |
| `embeddingModel` | `text-embedding-v4` | |
| `embeddingDim` | 自动探测 | 显式填则强校验 |
| `embeddingApiKeyEnv` | `KB_EMBED_API_KEY` | 凭据引用名，不是密钥 |
| `rerankBaseURL` | 空 | 完整 URL；留空则只用向量排序 |
| `rerankModel` | 空 | 如 `gte-rerank-v2` |
| `rerankProtocol` | `dashscope` | `dashscope` / `cohere` |
| `rerankTopN` | 8 | 精排返回条数上限，同时受查询 `k` 限制 |
| `generationProvider` / `generationModel` | 空 | 留空 = 当前会话默认模型 |
| `chunkSize` / `chunkOverlap` | 1200 / 150 | 长文档优先按章节、段落、列表和代码块切分，重叠以完整块为单位 |
| `autoRefine` | `true` | 轮次收尾自动提炼 |
| `maxNotesPerTurn` | 3 | 单轮最多产出几条 |
| `minTurnChars` | 120 | 低于此长度跳过提炼 |
| `timeoutMs` | 60000 | 单次外部请求超时 |

## 存储布局

```
<root>/<kb>/meta.json         库元数据（embedding 模型 / 维度 / 计数）
<root>/<kb>/notes.json        已发布条目（可读可改，权威数据）
<root>/<kb>/staging.json      待审条目（不进检索）
<root>/<kb>/vectors.bin       向量（Float32 平铺，可重建）
<root>/<kb>/vectors.idx.json  向量索引（id → 偏移）
<root>/<kb>/meter.json        token 与调用次数账本
```

## 常见动作

```
kb_remember({ content: "…一条原子结论…", kind: "fact", tags: ["dsh","插件"] })
kb_remember({ content: "…", publish: true })        # 跳过待审，立即进主库
kb_search({ query: "插件改完怎么生效", k: 5 })
kb_search({ query: "cordis.patch.yml", exact: true })
kb_library({ action: "get", kb: "global", id: "检索返回的条目ID" })
kb_ask({ question: "插件改动后要做什么？" })
kb_library({ action: "ingest", path: "F:/notes/xxx.md", title: "xxx" })
kb_library({ action: "stats" })
kb_library({ action: "reindex" })
```

字面检索和按 ID 读取正文只读取本地已发布条目。切片规则在导入时生效，`reindex` 会为已有条目重建向量。

兼容动作 `delete` 需要显式指定库名与 `confirm:true`，会把整库移到存储根下的 `.archive`。把归档目录移回存储根并恢复原名即可重新启用。

## 边界与已知限制

- **模型名要跟网关对齐**：千问AI平台/百炼等 MaaS 网关的 `/compatible-mode/v1/embeddings` 通常只接 `text-embedding-v4` / `v3`；`qwen3.7-text-embedding` 只在 `dashscope.aliyuncs.com` 原生端点有效。模型名不被网关识别时，上游回的是 `url error, please check url`——不是地址错。
- 多数网关单请求上限 10 条文本，`embeddingBatchSize` 默认已降到 10。
- 每个库的 embedding **端点与模型**目前共用全局配置（库元数据只记录用于校验的模型名/维度）；换模型要先 `reindex`。
- 只做文本检索，不含图片/OCR。
- 插件自己调 LLM 不计入 DSH 的会话 token 账本，所以本插件在 `meter.json` 里自记一份，`kb_library({action:"stats"})` 可查。
- 自动提炼是**旁路**：失败只记日志，不影响你的对话轮次；子 agent 会话不参与提炼。
- 桌面版把依赖打进 asar，插件按真实路径解析时拿不到带 `lib` 的副本，所以运行时不 import `@deepseek-ai/dsh-llm` / `dsh-credentials`，改为本地拼流与字符串引用。

## 开发

```bash
npm ci
npm run build
npm run smoke
npm run verify:pack
```

`npm run verify:pack` 会在临时目录打包、安装并检查宿主入口及前端物料。

## License

BSD-3-Clause
