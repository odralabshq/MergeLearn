# DECISIONS

## ADR-0001: Start advisory and local-first
Date: 2026-06-19

Decision: The MVP is advisory and educational, not a hard PR gate.

Context: The product's wedge is helping developers understand AI-generated changes, not replacing code review or CI.

Alternatives considered:
- Required merge blocker.
- Generic AI PR reviewer.

Why chosen: Lightweight local usage makes the first product loop faster to prove and avoids overclaiming safety.

Risks: Users may expect bug-finding guarantees; product copy and report wording must stay precise.

Reversal conditions: Only consider gates after the advisory packet proves useful and trustworthy.

## ADR-0002: Prefer deterministic evidence before LLM output
Date: 2026-06-19

Decision: Build Git/static/rule-based evidence collection before any LLM enhancement.

Context: The manual requires grounded claims, uncertainty, and privacy-preserving defaults.

Alternatives considered:
- LLM-first report generation.
- Full static-analysis platform first.

Why chosen: Deterministic evidence is testable, local, and less risky for private repositories.

Risks: Early reports may be basic until risk and context rules improve.

Reversal conditions: Add an optional LLM layer once the evidence packet is stable and redacted.

## ADR-0003: Use TypeScript/Node for the MVP
Date: 2026-06-19

Decision: Implement the MVP in TypeScript/Node.js.

Context: MergeLearn needs both a CLI and an MCP server. The official MCP TypeScript SDK is mature, npm packaging is straightforward, and TypeScript gives typed schemas for analyzer outputs.

Alternatives considered:
- Python with Python MCP SDK and GitPython.
- Go/Rust for static binaries.

Why chosen: TypeScript is the shortest path to an MCP-first CLI while still allowing direct Git CLI usage and fast Vitest tests.

Risks: Node packaging and ESM/CJS friction can slow setup; pin versions and add CLI smoke tests.

Reversal conditions: Reconsider if MCP TypeScript SDK churn blocks simple stdio tools or packaging becomes fragile.

## ADR-0004: Use Git plumbing as primary diff metadata source
Date: 2026-06-19

Decision: Collect file status, rename, binary, and line-count metadata from read-only Git plumbing (`diff --name-status -z`, `diff --numstat -z`) and use `parse-git-diff` only as a secondary hunk parser.

Context: Git itself is authoritative for statuses, binary flags, renames, and branch comparisons. A hunk parser is useful for report evidence but should not define core metadata.

Alternatives considered:
- simple-git only.
- Custom diff parser.
- parse-git-diff as primary metadata source.
- Existing generic Git MCP server.

Why chosen: Plumbing-primary metadata is safer and more deterministic while still allowing hunk-level evidence.

Risks: Git porcelain/plumbing `-z` parsing must be tested for renames, binaries, and path edge cases.

Reversal conditions: Replace parser or metadata strategy if fixture tests expose incorrect handling of renamed, binary, or unusual paths.

## ADR-0005: Lock Git analyzer to read-only commands and safe refs
Date: 2026-06-19

Decision: The core analyzer uses `execFile` argument arrays, a read-only Git subcommand whitelist, `--` path separators, `core.quotepath=false`, and explicit ref validation.

Context: MCP tools will eventually accept repo paths and refs from AI agents, so argument injection and accidental mutation need to be impossible by default.

Alternatives considered:
- Shelling out with composed command strings.
- Trusting MCP clients to provide safe refs.

Why chosen: The security boundary is cheap to enforce before MCP exists and expensive to retrofit later.

Risks: The initial ref allowlist may reject some valid but unusual Git ref names.

Reversal conditions: Expand the allowlist only with tests for the specific safe ref shape needed.

## ADR-0006: Defer Secretlint runtime integration until Node target is raised
Date: 2026-06-20

Decision: Keep the current best-effort in-process redaction for the MVP and defer direct Secretlint integration.

Context: Secretlint and its recommended preset are MIT-licensed and strong candidates for a future privacy/security layer. Current Secretlint installation guidance requires Node.js 22+, while this repository is currently running under Node v20.20.0. Pulling it into the hot path now would either break the current environment or force a runtime upgrade before the core product loop needs it.

Alternatives considered:
- Add `secretlint` and `@secretlint/secretlint-rule-preset-recommend` as dev/runtime dependencies now.
- Shell out to Docker or a downloaded Secretlint binary.
- Keep custom regex redaction forever.

Why chosen: The current redaction matrix covers common token classes and is tested locally. Secretlint should be added deliberately when the Node target is updated or when LLM prompt construction starts sending larger text contexts.

Risks: Custom regex redaction remains incomplete and must be described as best-effort, not a guarantee.

Reversal conditions: Integrate Secretlint once the project targets Node 22+, or add it as an optional external scanner if stronger redaction is needed before then.
