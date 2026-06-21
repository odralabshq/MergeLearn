# MergeLearn repository and product briefing for a new agent

This document is meant to be handed to a new coding agent with no other context.
It explains what this repository is, what product is being built, what already works,
how the code is organized, how to verify it, and what to do next.

## Read this first

MergeLearn, also called MergeGate or Code Understanding Assistant in earlier notes,
is a local-first tool for AI-heavy engineering teams. Its job is not to approve or
reject pull requests. Its job is to help a developer understand AI-assisted code
changes before trusting them.

The current product is a private dogfood MVP. It has a working TypeScript core,
CLI, MCP stdio server, Markdown/JSON packet renderer, privacy guards, automated
tests, package smoke tests, and Hermes MCP integration.

The primary output is a compact change understanding packet. A good packet tells
a reviewer what changed, why it may matter, where risk is concentrated, what
files to review first, what blast-radius hints exist, and what educational
self-check questions to ask themselves.

The product must remain advisory and educational by default. Do not turn it into
a hard merge blocker unless the human explicitly changes the product direction.
Do not turn it into a generic AI code review clone. The differentiator is
grounded change understanding and developer learning.

Most important safety rule: keep analysis local and deterministic by default.
Do not send private source code to an external LLM or service unless the user
explicitly configures that behavior. Raw diffs and source snippets are opt-in.

## Repository facts

- Repository path in the current environment: `/home/adam/mergeLearn`
- Package name: `mergelearn`
- Language/runtime: TypeScript on Node.js >= 20
- Package manager: npm
- License: PolyForm Noncommercial License 1.0.0 (`PolyForm-Noncommercial-1.0.0`); copyright holder: Odra Labs
- Current package status: private package, not public npm release
- CLI bin names after build/link: `mergelearn`, `mergelearn-mcp`
- Main source directory: `src/`
- Test framework: Vitest
- Persistent project memory: `docs/agent/`

## Product thesis

AI-generated or AI-assisted code is increasingly common, but teams still need to
understand and trust changes before merging or deploying them. A standard code
review bot often tries to find bugs or make pass/fail judgments. MergeLearn is
narrower and more educational: it makes the change easier to reason about.

The user-facing promise is:

1. Collect deterministic Git evidence locally.
2. Produce a compact packet that highlights review focus and risk hotspots.
3. Show confidence and uncertainty instead of pretending to be omniscient.
4. Teach developers how to inspect the change through self-check questions.
5. Fit naturally into CLI, MCP, and advisory CI workflows.

The first user is likely a developer or AI coding agent working in a local Git
repository. The second user is a team that wants a non-blocking CI artifact for
pull requests. The third user is an MCP-capable agent that needs a safe local
repo-analysis tool.

## Explicit non-goals for the current MVP

- Do not block merges by default.
- Do not claim to find every bug.
- Do not replace human review.
- Do not call external LLMs by default.
- Do not build auto-fix behavior into the MCP server.
- Do not run write-capable Git commands.
- Do not expose raw source by default.
- Do not recursively inspect submodule internals yet.
- Do not build a full semantic code index before the lightweight Git-first loop
  is proven useful.

## What works now

The MVP can analyze:

- Current working-tree changes.
- Branch diffs from a base ref to a head ref.
- Added, modified, deleted, renamed, copied, binary, CRLF, no-HEAD, detached
  HEAD, clean tree, untracked, and submodule pointer-change cases.

It can output:

- Structured JSON `ChangeContext`.
- Deterministic Markdown change understanding packet.
- Optional redacted raw diff in JSON.
- Optional bounded source snippets.

It is exposed as:

- Local CLI command.
- Local stdio MCP server.
- Advisory CI command suitable for artifact upload.

## Verification status

The local verification suite has passed with these commands:

```bash
npm run check
npm test
npm run build
npm run smoke:bin
npm pack --dry-run
```

At the time this briefing was written, the test suite contained 58 passing
Vitest tests. The smoke script exercises CLI JSON, CLI Markdown with snippets,
branch diff analysis, and MCP stdio tool listing.

Hermes MCP integration has also been dogfooded. The default Hermes profile has
a `mergelearn` MCP server pointing at `node /home/adam/mergeLearn/dist/mcp.js`
with allowed roots including `/home/adam/startup`, `/home/adam/.hermes/hermes-agent`,
and `/home/adam/mergeLearn`. Fresh Hermes sessions successfully called MergeLearn
against `/home/adam/startup/hermes-app` for both working-tree and branch-diff
analysis.

## Setup commands

Fresh local setup:

```bash
cd /home/adam/mergeLearn
npm install
npm run build
```

Full local verification:

```bash
npm run check
npm test
npm run smoke:bin
npm pack --dry-run
```

Run CLI from built output:

```bash
node dist/cli.js analyze --repo . --format markdown
node dist/cli.js analyze --repo . --format json
node dist/cli.js analyze --repo . --base main --head HEAD --format markdown
node dist/cli.js analyze --repo . --output mergelearn-output.md
```

Opt in to bounded snippets only when local source exposure is acceptable:

```bash
node dist/cli.js analyze --repo . --format markdown --snippets --max-snippets 3 --max-snippet-lines 8
```

## MCP usage

Build first:

```bash
npm run build
```

MCP stdio server command:

```bash
MERGELEARN_ALLOWED_ROOTS=/path/to/repos node /home/adam/mergeLearn/dist/mcp.js
```

Example MCP client config:

```json
{
  "mcpServers": {
    "mergelearn": {
      "command": "node",
      "args": ["/home/adam/mergeLearn/dist/mcp.js"],
      "env": {
        "MERGELEARN_ALLOWED_ROOTS": "/home/adam/mergeLearn:/path/to/other/repos"
      }
    }
  }
}
```

MCP tools:

- `analyze_current_changes`: working-tree-only analysis.
- `analyze_branch_diff`: base/head branch comparison.

The split between these tools is intentional. Do not make the working-tree tool
silently accept branch refs; it changes the threat model and was explicitly
separated during implementation.

## Advisory CI usage

The intended CI mode is non-blocking. Generate a Markdown packet and upload it
as an artifact or post it as a PR comment. The job may fail if MergeLearn itself
crashes, but it should not fail merely because a risk hotspot was found.

The README contains a GitHub Actions example. Use `fetch-depth: 0` for the
target repo so branch diffs have enough history.

## Architecture overview

The repository is intentionally small. CLI and MCP are thin entrypoints over a
shared deterministic core.

High-level data flow:

```text
CLI or MCP request
  -> collectChangeContext(options)
  -> Git evidence collection
  -> file classification
  -> risk hotspot analysis
  -> blast-radius hints
  -> repo context summaries
  -> optional snippets/raw diff
  -> JSON ChangeContext or Markdown packet
```

Primary modules:

- `src/cli.ts`: Commander-based CLI. Handles flags, output format, and file output.
- `src/mcp.ts`: MCP stdio server. Registers the two MCP tools.
- `src/core/diffCollector.ts`: Orchestrates Git collection and all annotations.
- `src/core/gitRunner.ts`: Read-only Git command execution allowlist.
- `src/core/refs.ts`: Git ref validation.
- `src/core/repoPath.ts`: Repository path validation and `MERGELEARN_ALLOWED_ROOTS`.
- `src/core/status.ts`: Git status parsing and untracked handling.
- `src/core/classify.ts`: File type, dependency, test, config, generated classification.
- `src/core/risk.ts`: Risk hotspot heuristics and review ordering.
- `src/core/blastRadius.ts`: Low-confidence import/reference hints.
- `src/core/repoContext.ts`: Nearby tests and sibling file summaries.
- `src/core/snippets.ts`: Opt-in bounded source snippet extraction.
- `src/core/redact.ts`: Best-effort secret redaction.
- `src/core/renderMarkdown.ts`: Deterministic Markdown packet renderer.
- `src/core/schema.ts`: Zod schemas for the public data contract.
- `src/core/types.ts`: TypeScript types inferred from schemas.
- `src/index.ts`: Public exports for package consumers.
- `src/version.ts`: Shared version constant checked against `package.json`.

## Core data contract

The main product contract is `ChangeContext` from `src/core/schema.ts`.
It contains:

- `repoPath`: repository basename only, not the absolute path.
- `mode`: `working-tree` or `branch-diff`.
- `baseRef` and `headRef`: present for branch diff analysis when applicable.
- `currentBranch`: current Git branch when available.
- `files`: changed file objects.
- `riskHotspots`: advisory risk objects.
- `blastRadiusHints`: low-confidence import/reference hints.
- `repoContext`: nearby tests and sibling files.
- `sourceSnippets`: opt-in bounded snippets.
- `totals`: file/addition/deletion counts.
- `rawDiff`: optional, redacted, JSON-only raw diff.

Changed file objects include path, old path, status, additions, deletions,
language, booleans for test/config/dependency/generated/binary, and hunk
summaries. Hunk context is intentionally omitted from default structured output
because parsed diff hunk headers can leak source-like text.

Risk hotspots currently cover these categories:

- `dependency-change`
- `config-change`
- `deleted-test`
- `prod-code-without-test`
- `deleted-production-file`
- `large-diff`

Each risk has a level, confidence, category, evidence path, why-it-matters text,
and suggested check. These are heuristics, not proof of a defect.

Blast-radius hints are deliberately labelled low-confidence. They search tracked
files for module-like string literals matching changed source file stems. Work is
capped at 25 changed source files and only tracked files are searched.

## Markdown packet shape

The Markdown renderer is deterministic and compact. It is intended to be useful
as a terminal report, CI artifact, or PR comment body.

A packet includes:

1. Summary.
2. Changed files table.
3. Risk hotspots.
4. Blast-radius hints.
5. Repo context.
6. Suggested review focus.
7. Optional source snippets.
8. Educational self-check questions with answers.

The renderer escapes Markdown table cells and code fences, caps long sections,
and emits omission notices instead of dumping huge output. This is intentional:
the packet should help a reviewer focus, not become a second diff viewer.

## Privacy and security model

Important invariants:

- The analyzer uses local Git and local filesystem reads only.
- No external LLM is called by the current implementation.
- Git commands go through `execFile`, not shell-composed command strings.
- Git subcommands are allowlisted and read-only.
- Git refs are validated before use.
- `MERGELEARN_ALLOWED_ROOTS` can confine repository access for MCP clients.
- Structured output minimizes `repoPath` to the repository basename.
- Raw diff is off by default and redacted when enabled.
- Source snippets are off by default, bounded, and redacted when enabled.
- Working-tree snippets skip symlinks that resolve outside the validated repo.
- Branch-diff snippets read from the requested `headRef` or `HEAD`, not from an
  unrelated working tree.

The redaction layer is best-effort. Do not describe it as a formal guarantee.
Secretlint integration was intentionally deferred because the current target is
Node 20 and current Secretlint guidance targets Node 22+.

## Test and fixture map

Key tests:

- `tests/core/diffCollector.test.ts`: Git diff collection, edge cases, snippets,
  branch diffs, redaction expectations, no-HEAD/clean/detached cases.
- `tests/core/risk.test.ts`: Risk heuristic behavior.
- `tests/core/blastRadius.test.ts`: Blast-radius hints and cost cap.
- `tests/core/redact.test.ts`: Best-effort secret redaction matrix.
- `tests/core/refs.test.ts`: Safe and unsafe Git ref validation.
- `tests/core/repoPath.test.ts`: Repository allowlist behavior.
- `tests/core/renderMarkdown.test.ts`: Markdown format, capping, escaping, and
  golden output.
- `tests/core/version.test.ts`: Shared version constant matches package metadata.
- `tests/cli/cli.test.ts`: CLI output and snippet limit flags.
- `tests/mcp/mcpServer.test.ts`: MCP stdio contract, tool schemas, error path,
  and branch-diff tool behavior.
- `tests/eval/fixtureEval.test.ts`: Higher-level fixture usefulness checks.

Important fixtures and golden files:

- `fixtures/typescript-api/`: TypeScript API example used by fixture evals.
- `tests/golden/change-packet.md`: Expected Markdown packet shape.
- `docs/EVAL_AUTHORING.md`: How to add more fixture/eval coverage.

When adding a new analyzer behavior, prefer a small temp-repo test or fixture
eval. Do not rely only on hand inspection.

## Package and scripts

Scripts from `package.json`:

- `npm run build`: compile TypeScript to `dist/`.
- `npm run check`: TypeScript typecheck with no emit.
- `npm test`: run Vitest once.
- `npm run smoke:bin`: build and run packaged CLI/MCP smoke.
- `npm run cli`: run source CLI with `tsx`.
- `npm run mcp`: run source MCP server with `tsx`.

Package dependencies are intentionally small: MCP TypeScript SDK, Commander,
parse-git-diff, and Zod. Dev dependencies are TypeScript, tsx, Vitest, and Node
types.

## Documentation map

Start here when resuming work:

1. `README.md`: user-facing setup, CLI, MCP, and CI instructions.
2. `docs/AGENT_REPO_BRIEFING.md`: this standalone product/repo briefing.
3. `docs/agent/AGENT_STATE.md`: durable current state and verification notes.
4. `docs/agent/HANDOFF.md`: compact continuation handoff.
5. `docs/agent/ARCHITECTURE.md`: architecture notes.
6. `docs/agent/DECISIONS.md`: ADR-style product and technical decisions.
7. `docs/agent/TEST_PLAN.md`: testing plan and coverage areas.
8. `docs/agent/OPUS_REVIEWS.md`: external reviewer findings and dispositions.
9. `docs/agent/DESIGN_REVIEW_EDUCATION.md`: review of the education/revision core with the planned structured `selfCheck` refactor, repo tips, and puzzle features.
10. `docs/MCP_SETUP.md`: MCP client setup details.
11. `docs/CLI_USAGE.md`: CLI install/link usage.
12. `docs/RELEASE_CHECKLIST.md`: private dogfood release checklist.
13. `docs/EVAL_AUTHORING.md`: fixture/eval authoring instructions.

The `docs/agent/opus_reviews_*.log` files are raw Opus/Kiro review logs.
They are useful for understanding why specific privacy/security changes were
made.

## Important decisions already made

- MVP is advisory and educational, not a merge gate.
- Deterministic Git evidence comes before LLM-generated prose.
- TypeScript/Node was chosen for first-class MCP SDK support.
- Git CLI/plumbing is authoritative for diff metadata.
- Git command execution is read-only and ref-validated.
- Secretlint runtime integration is deferred until Node target is raised or a
  stronger optional scanner is required.
- Raw diff and source snippets are opt-in.
- `analyze_current_changes` and `analyze_branch_diff` stay separate MCP tools.
- Branch-diff snippets, when enabled, read from the requested ref.
- CI mode is advisory by default.

## Known limitations and honest product boundaries

This is private dogfood ready, not public-release proven.

Known gaps:

- The risk engine is heuristic and intentionally conservative.
- Blast-radius is string-literal based, not a semantic import graph.
- Redaction is best-effort, not a security proof.
- Secretlint is not integrated yet.
- There is no LLM enhancement layer yet.
- There is no PR-comment posting command yet.
- CI setup currently produces an artifact; comment posting is future work.
- Large monorepo performance has not been broadly proven.
- Public product copy should avoid claiming bug-finding guarantees.

Do not hide these limitations. They are part of the product's trust model.

## Recommended next work

Highest-value next tasks:

1. Broader real-repo dogfood fixtures.
2. Optional PR comment posting after artifact-only CI is stable.
3. Release checklist automation if npm publishing becomes in scope.
4. More semantic/eval checks for packet usefulness.
5. Optional Secretlint integration after raising Node target to 22+.
6. Optional LLM enhancement layer over already-redacted, grounded evidence.
7. Optional AST/tree-sitter/Semgrep analyzers if deterministic heuristics are
   not enough.

Avoid premature work:

- Do not build hard merge blocking before advisory packets prove useful.
- Do not add auto-fix tools into MCP.
- Do not send source to external services before explicit configuration.
- Do not expand scope into a full generic code review bot.

## Instructions for a future coding agent

When you start work in this repo:

1. Read `docs/agent/AGENT_STATE.md` first.
2. Read this file.
3. Run `git status -sb` before editing.
4. Run at least `npm run check` before committing.
5. For code changes, also run `npm test` and usually `npm run smoke:bin`.
6. Keep changes small and reviewable.
7. Update `docs/agent/AGENT_STATE.md` and `docs/agent/HANDOFF.md` after a
   meaningful cycle.
8. If you change MCP surfaces, update `docs/MCP_SETUP.md`, README, and MCP tests.
9. If you change CLI flags, update README, `docs/CLI_USAGE.md`, and CLI tests.
10. If you change risk categories or packet structure, update schema, tests,
    golden Markdown, and this briefing if needed.

Before accepting a second-model review comment, verify it against source. Prior
Opus/Kiro reviews were useful, but review claims still need source verification.

When writing new features, keep the dependency order:

1. Core deterministic evidence.
2. Schema contract.
3. Tests.
4. CLI exposure.
5. MCP exposure.
6. Markdown rendering.
7. Docs.
8. Smoke/package verification.

## Useful manual test examples

Test this repo's working tree:

```bash
node dist/cli.js analyze --repo /home/adam/mergeLearn --format markdown
```

Test a Hermes app branch diff, replacing refs as needed:

```bash
node dist/cli.js analyze --repo /home/adam/startup/hermes-app --base origin/main --head HEAD --format markdown
```

## Glossary

- Change understanding packet: the Markdown or JSON summary MergeLearn emits.
- Risk hotspot: a deterministic advisory flag with evidence and confidence.
- Blast-radius hint: a low-confidence relationship between changed files and
  tracked files that may import/reference them.
- Repo context: nearby tests and sibling files related to changed paths.
- Source snippet: opt-in bounded lines of source around first changed hunks.
- MCP: Model Context Protocol, used here so AI agents can call MergeLearn as a
  local tool.
- Advisory CI: CI that produces a report but does not block PRs based on risk
  findings.

## One-sentence product description

MergeLearn is a local Git-first and MCP-first assistant that helps developers
understand AI-assisted code changes by producing compact, evidence-grounded,
privacy-conscious change packets with risk hotspots, review focus, blast-radius
hints, and educational self-check prompts.

