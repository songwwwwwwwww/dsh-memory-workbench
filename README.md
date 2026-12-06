# Memory Workbench for DeepSeek Harness

[简体中文](README.zh.md) · [Releases](https://github.com/songwwwwwwwww/dsh-memory-workbench/releases)

Memory Workbench gives DeepSeek Harness (DSH) agents a memory shared across sessions. Keep project decisions, software procedures, and troubleshooting notes in searchable libraries. The plugin prompts the agent to look up relevant notes when answering questions about software and tools.

![Memory Workbench workflow from review to retrieval and cited answers](docs/preview.svg)

- **Search and answer** with semantic retrieval, local literal matching, and optional reranking. Generated answers include source note IDs.
- **Review before publishing** notes distilled from eligible turns. Browse libraries, search, and review notes from the full-page workbench or sidebar.
- **Keep project libraries separate** and maintain a shared library for procedures used across projects.

## Install

Requires DeepSeek Harness 0.2.2-rc.5 or newer. Download the [v0.8.0 installation package](https://github.com/songwwwwwwwww/dsh-memory-workbench/releases/download/v0.8.0/songwwwwwwwww-dsh-memory-workbench-0.8.0.tgz) and run the following command from the download directory.

```sh
dsh plugin --profile desktop add ./songwwwwwwwww-dsh-memory-workbench-0.8.0.tgz
```

Replace `desktop` with your DSH profile name, reload DSH, and open **Memory Workbench**. If the profile uses the earlier `@dsh-external/dsh-kb-local` package, remove that plugin from the profile before adding Memory Workbench. The existing memory directory and `kb_*` tool names can still be used.

## Set up your library

1. Open **Settings** to choose a library root, or use the default `$DSH_HOME/kb`.
2. To use semantic search or generation, select **同意模型调用** (allow model calls).
3. Choose and test models in **Settings**, then save.

| Model | Setup |
| --- | --- |
| Embedding | Enter an OpenAI-compatible endpoint and its key. List models or enter a model ID, then test the draft connection. |
| Reranking | Enable when needed. Set the protocol, endpoint, and its own key. Select or enter the model ID, then test it. |
| Generation | Follow the DSH default or select a provider and model configured in DSH. Test either choice in the panel. |

Literal matching and reading published notes run locally. With consent, semantic search, publishing, and automatic distillation can send text to the configured model services and incur provider charges. Notes live in `notes.json`. Vector indexes can be rebuilt from those notes. Rebuild affected indexes after changing the embedding endpoint or model.

## Agent tools

| Tool | Use |
| --- | --- |
| `kb_search` | Search project memories or shared software procedures. Pass `exact: true` for literal matching. |
| `kb_remember` | Save a reusable note, usually to the review queue. |
| `kb_ask` | Answer a question with references to the retrieved notes. |
| `kb_library` | Manage libraries, read a note, import a document, or rebuild indexes. |

## Develop

```sh
npm ci
npm run build
npm run smoke
npm run verify:pack
```

See the [release guide](RELEASING.md) for packaging. The project uses the [BSD 3-Clause license](LICENSE).
