# MergeLearn

A local Git/MCP assistant that turns AI-assisted code changes into compact, evidence-grounded understanding packets.

Current status: early MVP construction. The first implemented slice is the CLI Git diff collector.

## Planned CLI

```bash
npm run cli -- analyze --repo . --format json
npm run cli -- analyze --repo . --base main --format markdown
npm run cli -- analyze --repo . --output mergelearn-output.md
npm run cli -- analyze --repo . --format markdown --snippets --max-snippets 3 --max-snippet-lines 8
npm run mcp
# MCP tools: analyze_current_changes, analyze_branch_diff
```

## Project memory

- Agent state and handoff files live under `docs/agent/`.
- MCP client setup lives at `docs/MCP_SETUP.md`.
- Fixture/eval authoring notes live at `docs/EVAL_AUTHORING.md`.
- CLI install/link usage lives at `docs/CLI_USAGE.md`.
- Private dogfood release checklist lives at `docs/RELEASE_CHECKLIST.md`.
