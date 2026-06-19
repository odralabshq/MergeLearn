# AGENT_STATE

Updated: 2026-06-20T00:21:23+02:00

## Current mission
Build MergeLearn / MergeGate / Code Understanding Assistant: a local-first, Git-first, MCP-first tool that helps AI-heavy engineering teams understand AI-generated code changes before trusting them.

## Current MVP scope
- CLI and MCP server over shared core logic.
- Analyze uncommitted working-tree changes and branch diffs.
- Produce compact Markdown/JSON change understanding packets.
- Identify evidence-grounded risk hotspots and review focus.
- Generate educational self-check prompts with answers.
- Advisory and educational, not a merge blocker.

## Repository state
- Path: `/home/adam/KnowMerge`
- Branch: `main`; latest committed baseline before MCP slice: `f630e13`.
- Separate product research report: not found; using manual thesis for now.

## Completed this cycle
- Created `docs/agent/` memory files.
- Researched OSS components and recorded adoption notes.
- Consulted Opus/Kiro on Phase 0 architecture and logged critique.
- Initialized TypeScript/Node project with CLI, build, and Vitest.
- Implemented `collectChangeContext()` with read-only Git commands.
- Added Zod schemas for the ChangeContext contract.
- Added safe ref validation and read-only Git command whitelist.
- Added deterministic Markdown renderer with self-check section.
- Added raw diff secret redaction for deterministic JSON output.
- Added temp-repo tests for working tree, branch rename, and unsafe ref rejection.
- Implemented MCP stdio server with `analyze_current_changes` tool.
- Added MCP stdio smoke test proving tool invocation returns structured `ChangeContext`.
- Added golden Markdown renderer test with compactness/no-invented-file assertions.
- Added clean working tree and no-HEAD repository tests.
- Added structured `riskHotspots` to `ChangeContext` with high-precision starter categories.
- Added risk unit tests for dependency/config/deleted-test/prod-code-without-test.
- Added binary, CRLF, and detached HEAD diff collector tests.
- Added a TypeScript API fixture example.

## Verification
- `npm run check` passes.
- `npm test` passes: 12 tests, including MCP stdio contract, renderer golden, risk heuristics, binary/CRLF/detached HEAD, clean tree, and no-HEAD coverage.
- `npm run build` passes.
- CLI smoke passes with `npm run --silent cli -- analyze --repo . --format json`.

## Known gaps
- MCP protocol currently exposes only `analyze_current_changes`; branch-diff behavior is available through optional `baseRef` but not a separate named tool.
- Structured `riskHotspots` contract populated with dependency/config/deleted-test/prod-code-without-test categories.
- Golden Markdown renderer test exists; more semantic/eval checks still needed.
- Binary/CRLF/detached HEAD tests exist; submodule handling still needs explicit coverage.
- `parse-git-diff` is now secondary for hunks, but still installed.

## Open design questions
- Default report output path and whether to add `mergelearn-output.md` to `.gitignore`.
- Exact MCP tool schema names beyond `analyze_current_changes`.
- Whether to replace custom redaction with Secretlint in the next privacy slice.

## Next 5 concrete actions
1. Define a scored fixture eval rubric.
2. Dogfood the CLI on this repo after the edge-case test commit.
3. Add explicit `analyze_branch_diff` MCP alias or document baseRef behavior.
4. Add submodule handling test/decision.
5. Consider Secretlint integration to replace custom redaction regexes.
