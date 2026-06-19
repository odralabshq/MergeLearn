# AGENT_STATE

Updated: 2026-06-19T23:57:13+02:00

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
- Branch: `main`, no commits yet.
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
- Added a TypeScript API fixture example.

## Verification
- `npm run check` passes.
- `npm test` passes: 3 tests.
- `npm run build` passes.
- CLI smoke passes with `npm run --silent cli -- analyze --repo . --format json`.

## Known gaps
- MCP server skeleton not implemented yet.
- Risk heuristics are still shallow and high-precision only.
- No golden Markdown snapshot tests yet.
- No no-HEAD, binary, CRLF, empty diff, or detached HEAD tests yet.
- `parse-git-diff` is now secondary for hunks, but still installed.

## Open design questions
- Default report output path and whether to add `mergelearn-output.md` to `.gitignore`.
- Exact MCP tool schema names beyond `analyze_current_changes`.
- Whether to replace custom redaction with Secretlint in the next privacy slice.

## Next 5 concrete actions
1. Implement MCP server exposing `analyze_current_changes` over the shared core.
2. Add MCP smoke test or local protocol invocation test.
3. Add golden Markdown renderer test with length/no-hallucinated-file assertions.
4. Add no-HEAD and empty-diff fixture tests.
5. Dogfood the CLI on this repo after the first local commit.
