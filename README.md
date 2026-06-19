# MergeLearn

A local Git/MCP assistant that turns AI-assisted code changes into compact, evidence-grounded understanding packets.

Current status: early MVP construction. The first implemented slice is the CLI Git diff collector.

## Planned CLI

```bash
npm run cli -- analyze --repo . --format json
npm run cli -- analyze --repo . --base main --format markdown
npm run mcp
```

## Project memory

Long-running agent state lives in `docs/agent/`.
