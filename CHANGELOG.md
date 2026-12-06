# Changelog

## 0.8.0

- Gives embedding, reranking, and generation separate controls for selecting and testing models. Embedding and reranking can use unsaved connection details. Generation can follow the DeepSeek Harness default or select a provider and model from the host.
- Opens the knowledge base in Search, with semantic and literal matching, library filters, expandable results, and per-library review.
- Isolates same-name projects, keeps pending replacements searchable until approval, and validates vectors before publishing.
- Prompts the agent to look up software usage, and refines eligible completed turns with stronger evidence checks for automatic publication.

To install, download `songwwwwwwwww-dsh-memory-workbench-0.8.0.tgz` and run:

```sh
dsh plugin --profile desktop add ./songwwwwwwwww-dsh-memory-workbench-0.8.0.tgz
```

Use the profile name from your DSH installation. Review project aliases if upgrading a legacy directory-name library. Rebuild each affected index after changing the embedding endpoint or model.
