# TEST_PLAN

## Initial test layers
- Unit tests for Git diff collection.
- Unit tests for file classification.
- Unit tests for risk heuristics.
- Renderer snapshot/golden tests.
- Integration tests using fixture repositories.
- MCP tool smoke tests.
- CLI smoke tests.

## Fixture repository plan
1. TypeScript API with source and test changes.
2. Config/env change.
3. Dependency change.
4. Docs-only change.
5. Auth/permission-like path change.
6. Database migration-like path change.

## Manual verification commands
- `npm run check`
- `npm test`
- `npm run build`
- `npm run --silent cli -- analyze --repo . --format json`
- MCP stdio smoke via `tests/mcp/mcpServer.test.ts`

## Current automated coverage
- Temp Git repository with committed base plus working-tree modifications.
- Untracked file detection including path-substring collision case.
- Branch diff with rename metadata.
- Hunk metadata omits source-like hunk context unless explicitly represented by opt-in snippets.
- Unsafe ref rejection through dedicated ref validator matrix.
- Dependency/config/deleted-test/deleted-production/large-diff/prod-code-without-test risk signals, with severity/confidence sorting and package-manager-specific dependency review hints.
- Import/reference blast-radius hints for changed modules with tracked callers, using module-like string literal matching and low-confidence wording.
- Repo-context summaries for nearby tracked tests and sibling files.
- Bounded source snippets around changed hunks with redaction; source snippets are opt-in, can be read from working tree or branch `headRef`, symlink reads outside the repo are skipped, and snippet count/line limits are configurable.
- Raw diff redaction for token-like values.
- Redaction matrix covers AWS, GitHub, Slack, Google API keys, bearer JWTs, URL userinfo credentials, generic assignments, and private keys.
- Clean working tree returns an empty context.
- Repository allowlist rejection via `MERGELEARN_ALLOWED_ROOTS`, with dedicated repoPath tests.
- MCP non-git repository calls return tool errors.
- Repository without a HEAD commit still reports added files.
- Binary file modifications preserve binary flag and zero line counts.
- CRLF edits, submodule pointer changes, and detached HEAD checkouts are handled deterministically.
- Golden Markdown renderer test with compactness/no-hallucinated-file assertions, +N review-path truncation coverage, and Markdown table/fence escaping coverage.
- CLI output-file behavior via `--output`.

## Evaluation rubric
A packet is useful when it is compact, grounded in file evidence, honest about uncertainty, and suggests a concrete review path. The first automated rubric reports total, passed, score, and failed checks for the TypeScript API fixture: expected changed files, config risk detection, no false prod-code risk when a nearby test changes, self-check presence, compactness, and no invented file names. Additional fixture evals cover deleted-test, dependency-change packets including package-lock evidence, docs-only low-noise behavior, and large synthetic diffs with explicit omission notices.

## Known gaps
- MCP stdio smoke tests verify distinct schemas for working-tree-only `analyze_current_changes` and branch-diff `analyze_branch_diff`.
- Golden Markdown renderer test exists; add more fixture-based semantic evals next.
- Failure-mode cases still needed: recursive submodule internals if that becomes product scope.
- Scored fixture eval for required facts, config risk, self-check presence, compactness, and no invented missing file; additional fixture evals cover deleted-test and dependency-change risks.
