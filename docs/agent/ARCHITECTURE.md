# ARCHITECTURE

## Read this first
MergeLearn starts as a local CLI plus MCP server over shared deterministic core logic. The first useful slice is a Git diff collector that returns structured changed-file evidence. LLM usage is deferred until deterministic evidence, risk rules, and Markdown rendering work locally.

## Components
1. CLI entrypoint: human/manual usage and smoke tests.
2. MCP server: exposes the same analysis to AI coding agents.
3. Git diff collector: reads working tree or branch diffs via Git.
4. File classifier: identifies tests, configs, dependencies, generated files, and language.
5. Risk heuristic engine: transparent path/content rules with evidence.
6. Packet renderer: compact Markdown report.
7. Fixture/evaluation harness: regression tests and golden outputs.

## Data flow
Developer or agent calls CLI/MCP -> core analyzer collects Git evidence -> classifier/risk/blast-radius engines annotate evidence -> renderer emits Markdown/JSON packet.

## Core contract
`ChangeContext` contains changed files, totals, optional redacted raw diff, structured `riskHotspots`, structured `blastRadiusHints`, structured `repoContext`, and bounded `sourceSnippets`. Risk hotspots are advisory objects with level, category, evidence path, why-it-matters text, and suggested check. Blast-radius hints currently point from changed modules to tracked files with import/reference matches. Repo context summarizes nearby tracked tests and sibling files for changed paths. Source snippets are opt-in (`--snippets` or `includeSnippets: true`), skipped for branch diffs until ref-aware extraction exists, bounded by `maxSnippets`/`maxSnippetLines`, and redacted before exposure.

## Privacy model
- Local-first by default.
- No source code is sent to an external LLM unless explicitly configured later.
- Reports are written or printed locally.
- Repo path access can be confined with `MERGELEARN_ALLOWED_ROOTS` (path-delimited allowlist).
- Structured output uses the repository basename for `repoPath` instead of echoing the absolute path.
- Raw diff output is redacted before deterministic JSON output.
- Secrets must be redacted before any future LLM prompts.
- Default output files should be ignored by Git.

## Initial stack proposal
TypeScript/Node.js, using the Git CLI for collection, Vitest for tests, and the official MCP TypeScript SDK for the server. This keeps MCP support first-class while avoiding custom Git parser work in the first slice.

## Extension points
- Optional tree-sitter/ast-grep/Semgrep analyzers.
- Optional repo-packing/context builder.
- Optional LLM packet enhancer over grounded context.
- Optional GitHub Action only after local/MCP loop is useful.
