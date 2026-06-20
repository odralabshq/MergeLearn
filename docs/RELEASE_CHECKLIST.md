# Release checklist

This checklist is for a private dogfood release. Do not use it to publish publicly until product/legal ownership is explicit.

## Preconditions

- `npm run check` passes.
- `npm test` passes.
- `npm run smoke:bin` passes.
- `npm pack --dry-run` contains only `dist`, public docs, `README.md`, and `package.json`.
- `docs/agent/AGENT_STATE.md` and `docs/agent/HANDOFF.md` are current.

## Privacy review

- Raw diff output is opt-in only.
- Source snippets are opt-in only.
- Snippet count and line limits are set for MCP clients.
- `MERGELEARN_ALLOWED_ROOTS` is set for MCP usage.
- No private repo contents are sent to external LLMs by default.

## Local install smoke

```bash
npm install
npm run build
npm link
mergelearn analyze --repo . --format markdown
mergelearn analyze --repo . --format json --snippets --max-snippets 2 --max-snippet-lines 6
mergelearn-mcp
npm unlink -g mergelearn
```

## Dogfood scenario

Run against a small branch with:

- one source change with tests,
- one source change without tests,
- one config or dependency change,
- one docs-only change.

Expected packet properties:

- compact Markdown with omission notices when needed,
- no hallucinated files,
- risk confidence labels,
- review path ordered by risk,
- educational self-check with answers.
