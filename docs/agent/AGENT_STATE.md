# AGENT_STATE

Updated: 2026-06-21T15:31:30+02:00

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
- Path: `/home/adam/mergeLearn`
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
- Added scored fixture usefulness eval for the TypeScript API fixture.
- Added explicit MCP `analyze_branch_diff` tool and smoke test.
- Ran Opus/Kiro post-MVP critique and fixed its top test-pairing recommendation.
- Replaced brittle untracked detection and POSIX-only `/dev/null` with porcelain `isUntracked` + `os.devNull`.
- Broadened best-effort redaction patterns and added a redaction test matrix.
- Added repoPath validation and optional `MERGELEARN_ALLOWED_ROOTS` confinement.
- Converted fixture usefulness eval into an explicit report with total/passed/score/failed fields.
- Added deleted-production-file and large-diff risk signals.
- Added submodule pointer-change coverage and documented the MVP decision not to expand submodule internals.
- Minimized structured `repoPath` exposure to repository basename only.
- Added fixture evals for deleted-test and dependency-change scenarios.
- Added first import/reference blast-radius hints to `ChangeContext` and Markdown output.
- Added CLI `--output` support and ignored `mergelearn-output.md`.
- Added +N truncation note when compact review path omits files.
- Added MCP client setup documentation with allowed-roots guidance.
- Documented Secretlint deferral decision because current local Node is v20 and Secretlint requires Node 22+.
- Extended dependency fixture eval to include package-lock changes.
- Added repo-context summaries with nearby tests/sibling files for changed paths.
- Added fixture/eval authoring documentation.
- Added package-manager-specific dependency review hints.
- Added bounded, redacted source snippets around first changed hunks.
- Added severity sorting for risk hotspots and review paths.
- Processed Opus/Kiro follow-up critique: snippets are now opt-in, branch snippets skipped, symlink snippet reads contained.
- Tightened prod-code-without-test using existing nearby tests from `repoContext` and added docs-only negative eval.
- Capped/escaped Markdown risk rows and code fences for compactness/format safety.
- Split MCP semantics so `analyze_current_changes` is working-tree-only and `analyze_branch_diff` owns branch comparisons.
- Tightened blast-radius matching to module-like string literals and marked hints low-confidence.
- Added larger-diff packet eval for compactness/omission notices.
- Added optional snippet count/line limits to core, CLI, and MCP.
- Added opt-in ref-aware branch-diff snippets from `headRef`/`HEAD`.
- Added CLI install/link usage docs and package metadata/smoke script.
- Added confidence labels to structured risk hotspots and Markdown risk rows.
- Added private dogfood release checklist.
- Processed Opus/Kiro packaging checkpoint review and fixed must-fix privacy/security issues.
- Thickened `smoke:bin` to exercise CLI JSON, Markdown snippets, branch diff, and MCP tool listing.
- Centralized CLI/MCP version constant and added package-version regression test.
- Added blast-radius search cap and tracked-file-only release note/test.
- Added README setup instructions for CLI, MCP server use, and advisory CI/GitHub Actions.
- Added MergeLearn to Hermes MCP config and verified it on `/home/adam/startup/hermes-app`.
- Added standalone repo/product briefing at `docs/AGENT_REPO_BRIEFING.md` for future agents.
- Added education-core design review at `docs/agent/DESIGN_REVIEW_EDUCATION.md` (static self-check gap, structured `selfCheck` refactor, repo tips, fill-in-the-blank puzzles, MCP quiz angle).
- Implemented structured `ChangeContext.selfCheck` and `ChangeContext.repoTips` from the deep-research report.
- Added deterministic evidence-backed self-check generation from risks, blast-radius hints, repo context, repo tips, and opt-in snippets.
- Added snippet-gated cloze/MCQ generation for source-code languages only, with redaction, username/path-token filtering, deterministic shuffled choices, and prompt answer-leak prevention.
- Rendered repo tips, self-check prompts, and a separate answer key in Markdown packets.
- Logged Opus 4.8 post-implementation review and fixed its must-fix privacy/quality findings.
- Added a TypeScript API fixture example.
- Added `docs/MERGELEARN_FULL_GUIDE.md`, a holistic setup, usage, functionality, architecture, privacy, MCP, CI, and learning-workflow guide linked from README and included in npm package dry-run output.

## Verification
- `npm run check` passes.
- `npm test` passes: 63 tests, including CLI output/snippet limits and structured learning assertions, MCP stdio contract/error path and `selfCheck`/`repoTips` propagation, branch-diff MCP alias, renderer golden/truncation/capping/escaping, larger-diff compactness eval, opt-in bounded source snippets, snippet symlink containment, ref validation, repoPath allowlist, version sync, risk heuristics, severity sorting, docs-only low-noise eval, package-manager-specific dependency hints, capped low-confidence blast-radius hints, repo-context summaries, structured self-check/repo-tip generators, fixture evals, redaction matrix, submodule pointer, binary/CRLF/detached HEAD, clean tree, no-HEAD, and robust untracked coverage.
- `npm run build` passes.
- `npm run smoke:bin` passes.
- `npm pack --dry-run` passes with dist plus public docs including `docs/MERGELEARN_FULL_GUIDE.md`, README, LICENSE, and package metadata only.
- CLI smoke passes with `npm run --silent cli -- analyze --repo . --format json`.
- Hermes MCP integration passes: `hermes mcp test mergelearn` discovers 2 tools; a fresh Hermes session called MergeLearn on `/home/adam/startup/hermes-app` for working-tree and branch-diff analysis.
- Final education-slice dogfood passed on this repo, `/home/adam/startup/hermes-app`, a public `octocat/Hello-World` clone, and a synthetic TypeScript repo. Checked that prose/doc clozes and username/path-token answer leaks are absent, while a code-derived cloze/MCQ still appears for TypeScript source changes.

## Known gaps
- MCP protocol exposes distinct working-tree and branch-diff tools.
- Structured `riskHotspots` contract populated with dependency/config/deleted-test/prod-code-without-test categories.
- Golden Markdown renderer test exists; more semantic/eval checks still needed.
- Binary/CRLF/detached HEAD tests exist; submodule pointer changes are covered but not recursively expanded.
- `parse-git-diff` is now secondary for hunks, but still installed.

## Open design questions
- Whether to replace custom redaction with Secretlint after raising Node target to 22+.
- Whether source snippets stay useful enough to justify deeper ref-aware extraction and future AST/tree-sitter puzzles.
- Whether advisory CI should eventually post a PR comment or remain artifact-only.

## Next 5 concrete actions
1. Dogfood structured self-check/repo tips on more real repos before public release.
2. Consider optional AST/tree-sitter-backed puzzle generation only after deterministic heuristics prove useful.
3. Add release automation if npm/package publishing becomes in scope.
4. Revisit Secretlint when Node target is raised to 22+.
5. Decide whether advisory CI should post PR comments, still without becoming a hard gate.
