# HANDOFF

## Current state
The repository has a tested TypeScript CLI/core/MCP slice. `collectChangeContext()` analyzes working-tree or branch diffs using read-only Git commands, validates the Zod ChangeContext contract, redacts raw diff secrets, renders JSON/Markdown packets with risk hotspots, repo tips, and structured educational self-checks, and is exposed through MCP stdio as `analyze_current_changes` and `analyze_branch_diff`.

## What works
- `npm run check`
- `npm test` currently passes 63 tests.
- `npm run build`
- `npm run smoke:bin`
- `npm pack --dry-run`
- `npm run --silent cli -- analyze --repo . --format json`
- `node dist/cli.js analyze --repo . --format markdown`
- Hermes MCP config includes `mergelearn`; `hermes mcp test mergelearn` discovers 2 tools.

## What changed most recently
- Phase 0 docs and OSS research completed.
- Opus/Kiro architecture review completed and logged.
- Opus recommendations 1-6 were mostly implemented.
- TypeScript API fixture example added under `fixtures/typescript-api/`.
- MCP stdio server added at `src/mcp.ts` with working-tree `analyze_current_changes` and branch-diff `analyze_branch_diff` tools.
- MCP smoke/contract test added at `tests/mcp/mcpServer.test.ts`.
- Renderer golden test added at `tests/core/renderMarkdown.test.ts` with golden output in `tests/golden/change-packet.md`.
- Clean working tree and no-HEAD diff collector tests added.
- Structured risk hotspot engine added at `src/core/risk.ts` with focused unit tests.
- Binary, CRLF, and detached HEAD diff collector tests added.
- Scored fixture eval added at `tests/eval/fixtureEval.test.ts`.
- Opus/Kiro post-MVP critique logged; top risk pairing recommendation fixed.
- Untracked detection now uses porcelain `isUntracked` and `os.devNull` for synthetic diffs.
- Best-effort redaction patterns broadened with a token/credential test matrix.
- RepoPath allowlist validation added via `MERGELEARN_ALLOWED_ROOTS`.
- Fixture eval now reports total/passed/score/failed fields.
- Deleted-production-file and large-diff risk signals added.
- Submodule pointer-change coverage added; recursive submodule internals are intentionally out of MVP scope for now.
- Structured `repoPath` now exposes only the repo basename.
- Fixture eval coverage added for deleted-test and dependency-change scenarios.
- Initial import/reference blast-radius hints added to `ChangeContext` and Markdown output.
- CLI `--output` support added; `mergelearn-output.md` is gitignored.
- Compact review path now notes +N omitted files when more than eight files changed.
- MCP setup documentation added at `docs/MCP_SETUP.md`.
- Secretlint integration decision documented: defer until Node target is 22+ or optional external scanner is needed.
- Dependency fixture eval now includes package-lock evidence.
- Repo-context summaries added for nearby tests and sibling files.
- Fixture/eval authoring docs added at `docs/EVAL_AUTHORING.md`.
- Package-manager-specific dependency review hints added.
- Bounded source snippets added with redaction before Markdown/JSON exposure.
- Follow-up Opus/Kiro critique processed: snippets are opt-in and symlink-contained; branch-diff snippets are skipped until ref-aware extraction exists.
- Prod-code-without-test now uses existing nearby tests from repo context; docs-only low-noise eval added.
- Markdown risk rows and source fences are capped/escaped for compactness/format safety.
- MCP tool semantics are split: current changes are working-tree-only; branch comparisons use `analyze_branch_diff`.
- Blast-radius matching tightened to module-like string literals and marked low-confidence.
- Larger-diff packet eval added to guard compactness and omission notices.
- Snippet count/line limits added to core, CLI, and MCP.
- Opt-in branch-diff snippets now read bounded redacted snippets from `headRef`/`HEAD`.
- CLI usage docs, npm-link guidance, package exports/engine metadata, and `smoke:bin` were added.
- Structured risk hotspots and Markdown risk rows now include confidence labels.
- Private dogfood release checklist added at `docs/RELEASE_CHECKLIST.md`.
- Packaging checkpoint Opus/Kiro review processed; hunk-context leak closed; security/default/error-path tests added; MCP root warning added.
- `smoke:bin` now exercises CLI JSON, Markdown snippets, branch diff, and MCP tool listing.
- CLI/MCP version now comes from a shared version constant with package metadata regression coverage.
- Blast-radius hint work is capped at 25 changed source files and documented as tracked-file-only.
- README now explains CLI setup, MCP server setup, and advisory GitHub Actions CI usage.
- MergeLearn is installed into Hermes MCP tools as server `mergelearn` with both tools enabled.
- Fresh Hermes sessions successfully called MergeLearn against `/home/adam/startup/hermes-app` for working-tree and branch-diff analysis.
- Standalone repo/product briefing for future agents added at `docs/AGENT_REPO_BRIEFING.md`.
- Severity sorting added for risk hotspots and review path ordering.
- Structured `ChangeContext.selfCheck` and `repoTips` implemented from the deep research report.
- Markdown packets now render repo tips, self-check prompts, and a separate answer key.
- Snippet-derived cloze/MCQ questions are opt-in, source-code-language-gated, redaction-safe, and protected against username/path-token leaks.
- Opus 4.8 post-implementation review completed; must-fix privacy/quality issues were addressed.
- Final dogfood passed on mergeLearn, `/home/adam/startup/hermes-app`, public `octocat/Hello-World`, and a synthetic TypeScript repo.
- Holistic full guide added at `docs/MERGELEARN_FULL_GUIDE.md` and linked from README.

## What to read first after reset
1. `docs/agent/AGENT_STATE.md`
2. `docs/MERGELEARN_FULL_GUIDE.md`
3. `docs/AGENT_REPO_BRIEFING.md`
4. `docs/agent/OPUS_REVIEWS.md`
5. `docs/agent/ROADMAP.md`
6. `docs/agent/ARCHITECTURE.md`
7. `docs/agent/TEST_PLAN.md`
8. `long_running_agent_manual_mergelearn.md`

## Immediate next action
Private dogfood MVP plus the structured education slice are satisfied locally and through Hermes MCP. Next useful work is broader real-repo dogfood, optional release automation, or a product decision on PR-comment CI integration.

## Human input needed
None right now.

## Safety boundaries
Do not send private source code to external LLMs by default. Keep Git analyzer read-only. Ask before any remote push, production deployment, credentials, or paid/cost-incurring service use.
