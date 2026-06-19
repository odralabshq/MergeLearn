# RESEARCH_NOTES

This file records OSS components and product inspirations evaluated for MergeLearn.

## Research queue
- MCP SDKs for TypeScript and Python.
- Git diff libraries and direct Git CLI usage.
- Tree-sitter grammars.
- ast-grep.
- Semgrep OSS.
- PR-Agent / Qodo Merge OSS lineage.
- Repo-packing tools such as Repomix.
- Code graph/index formats such as SCIP/LSIF.
- Existing Git/GitHub/filesystem MCP servers.

Entries below should use this shape:

```markdown
## Tool / Repo: name
URL:
License:
Language:
Maturity:
Installation complexity:
What it does well:
What it does poorly:
Relevant components:
Security/privacy concerns:
Adopt/wrap/fork/ignore:
Reason:
Next action:
```

## Tool / Repo: Model Context Protocol TypeScript SDK
URL: https://github.com/modelcontextprotocol/typescript-sdk
License: MIT on npm package; GitHub notes Apache-2.0 for new contributions with existing MIT code.
Language: TypeScript
Maturity: Official SDK, high adoption, current npm release observed as 1.29.0.
Installation complexity: Low for Node projects.
What it does well: First-class MCP server/client primitives, stdio transport, examples, schema support.
What it does poorly: MCP protocol churn means version pinning and smoke tests matter.
Relevant components: `McpServer`, `StdioServerTransport`, tool schemas.
Security/privacy concerns: Server tools must validate repo paths and avoid accidental mutation.
Adopt/wrap/fork/ignore: Adopt.
Reason: Required for MCP-first MVP and matches a TypeScript CLI stack.
Next action: Add an MCP wrapper after deterministic CLI behavior is tested.

## Tool / Repo: Git CLI plus simple-git
URL: https://www.npmjs.com/package/simple-git
License: MIT
Language: TypeScript/JavaScript
Maturity: Very widely used npm package; current search result observed 3.36.0.
Installation complexity: Low, requires local `git` binary.
What it does well: Typed wrapper for common Git operations.
What it does poorly: Diff parsing still requires either raw Git output parsing or another parser.
Relevant components: status, branch, raw Git command execution.
Security/privacy concerns: Avoid mutating commands in analyzer paths; pass arguments without shell interpolation.
Adopt/wrap/fork/ignore: Wrap lightly or use direct `child_process` Git first.
Reason: Direct Git CLI gives maximum control for read-only analyzer commands.
Next action: Implement read-only `git` runner using `spawnFile`/`execFile` style APIs.

## Tool / Repo: parse-git-diff
URL: https://github.com/yeonjuan/parse-git-diff
License: MIT
Language: TypeScript
Maturity: Small but current; search observed v0.0.20 published in 2026.
Installation complexity: Low.
What it does well: Parses Git diff into typed AST including file/chunk/change shapes.
What it does poorly: Smaller community than `parse-diff`; validate edge cases with fixtures.
Relevant components: Diff AST for hunks and file statuses.
Security/privacy concerns: No external data flow; parser runs locally.
Adopt/wrap/fork/ignore: Adopt behind our own normalized `ChangeContext` type.
Reason: Faster than custom parser and TypeScript-native.
Next action: Add fixture tests for added, modified, deleted, and renamed files.

## Tool / Repo: Repomix
URL: https://www.npmjs.com/package/repomix
License: not verified from search snippet; verify before dependency adoption.
Language: TypeScript/JavaScript CLI
Maturity: Popular repo-packing tool; search result highlights token counting, gitignore awareness, Secretlint, and tree-sitter compression.
Installation complexity: Low through `npx repomix` or npm.
What it does well: Packs repositories into LLM-friendly formats with token/security features.
What it does poorly: Whole-repo packing can over-collect context; product needs diff-focused packets first.
Relevant components: Context-packing design, ignore handling, token counts, secret checks.
Security/privacy concerns: Packing source for LLM use is sensitive; should be opt-in only.
Adopt/wrap/fork/ignore: Use as design inspiration first; optional integration later.
Reason: MVP should avoid broad code upload paths before deterministic diff reports work.
Next action: Revisit for optional context builder after local packet renderer exists.

## Tool / Repo: Tree-sitter
URL: https://github.com/tree-sitter/tree-sitter
License: MIT
Language: C/Rust bindings and many grammars
Maturity: Very mature; search observed 25k+ stars and 2026 releases.
Installation complexity: Medium when bundling grammars per language.
What it does well: Fast robust syntax trees for many languages.
What it does poorly: Per-file syntax only; not full project semantic analysis.
Relevant components: Symbol extraction, function/class boundary detection, changed-symbol mapping.
Security/privacy concerns: Local parsing only.
Adopt/wrap/fork/ignore: Defer direct adoption.
Reason: Valuable for Phase 4, but Phase 1 can ship without AST complexity.
Next action: Start with path/ripgrep heuristics; add tree-sitter when symbol extraction is needed.

## Tool / Repo: ast-grep
URL: https://github.com/ast-grep/ast-grep
License: MIT
Language: Rust CLI with Node bindings
Maturity: Mature polyglot structural search tool; search observed 14k+ stars.
Installation complexity: Low as optional CLI or npm package, medium as required dependency.
What it does well: AST structural search, lint, rewrite, JSON output, many languages.
What it does poorly: Requires rule design; may be too heavy for the first diff collector.
Relevant components: Pattern-based symbol/risk scans and custom educational evidence.
Security/privacy concerns: Local-only if invoked as CLI.
Adopt/wrap/fork/ignore: Optional integration later.
Reason: Better as Phase 4/5 analyzer than Phase 1 dependency.
Next action: Keep architecture extension point for optional analyzers.

## Tool / Repo: Semgrep Community Edition
URL: https://github.com/semgrep/semgrep
License: LGPL-2.1 for CE engine; registry rules have separate licensing.
Language: OCaml/Python CLI
Maturity: Mature static-analysis ecosystem; search observed current 2026 releases.
Installation complexity: Medium because Python/CLI install and rule configuration are external.
What it does well: Pattern-based local SAST across many languages, CI/editor workflows.
What it does poorly: Rule quality/noise management and licensing of rule packs require care.
Relevant components: Optional security/risk evidence for auth, injection, secrets, unsafe APIs.
Security/privacy concerns: Local engine can avoid upload; cloud/platform features are out of MVP scope.
Adopt/wrap/fork/ignore: Optional wrapper later, not first dependency.
Reason: Useful risk signal but overkill before basic packets and fixtures exist.
Next action: Document optional analyzer interface before integrating Semgrep.

## Tool / Repo: PR-Agent / Qodo Merge lineage
URL: https://github.com/the-pr-agent/pr-agent
License: Apache License per PyPI/search; Qodo blog says project returned to Apache-2.0 in 2026.
Language: Python
Maturity: Mature PR automation project with GitHub/GitLab/Bitbucket/Azure support.
Installation complexity: Medium/high for self-hosted PR workflows and LLM credentials.
What it does well: PR description, review, improvement suggestions, compression strategy, provider integrations.
What it does poorly: Product shape is generic PR review; MergeLearn must not clone it.
Relevant components: Diff compression and prompt-organization ideas.
Security/privacy concerns: LLM provider credentials and code upload are central; avoid in local MVP.
Adopt/wrap/fork/ignore: Use as inspiration only for now.
Reason: The manual explicitly differentiates from generic PR review.
Next action: Study compression ideas when adding optional LLM enhancement.

## Tool / Repo: SCIP Code Intelligence Protocol
URL: https://github.com/scip-code/scip
License: Apache-2.0
Language: Protocol with Go/Rust/TypeScript bindings and language indexers.
Maturity: Active Sourcegraph-backed protocol; search observed 2026 release.
Installation complexity: High for first MVP because language-specific indexers are needed.
What it does well: Language-agnostic code intelligence for definitions/references.
What it does poorly: Requires index generation and build/language setup.
Relevant components: Future precise blast-radius engine.
Security/privacy concerns: Local indexes are safe, but can include broad code metadata.
Adopt/wrap/fork/ignore: Defer.
Reason: Too heavy for first local diff MVP.
Next action: Revisit if heuristic reference search becomes insufficient.

## Tool / Repo: LSIF
URL: https://microsoft.github.io/language-server-protocol/overviews/lsif/overview/
License: Format/spec; implementations vary.
Language: Protocol over LSP concepts.
Maturity: Historically important, but LSIF.dev says LSIF is superseded by SCIP.
Installation complexity: High due to language-specific indexers.
What it does well: Persisted language-server knowledge for code navigation.
What it does poorly: Older ecosystem; SCIP appears to be the successor direction.
Relevant components: Product inspiration for blast-radius/code-intelligence outputs.
Security/privacy concerns: Local indexes can include broad source metadata.
Adopt/wrap/fork/ignore: Ignore for implementation; use only as historical context.
Reason: Prefer SCIP if precise code intelligence becomes necessary.
Next action: None for MVP.

## Tool / Repo: Model Context Protocol reference Git server
URL: https://github.com/modelcontextprotocol/servers
License: MIT for reference servers per search result.
Language: Mixed reference servers, Git server historically Python.
Maturity: Reference implementation, not product-specific.
Installation complexity: Low/medium.
What it does well: Demonstrates MCP tools for Git status/diff/log operations.
What it does poorly: Exposes generic Git operations rather than learning-focused packets.
Relevant components: MCP tool naming, stdio server patterns, local repo access patterns.
Security/privacy concerns: Generic Git tools may mutate repos; MergeLearn should expose read-only analyzer tools first.
Adopt/wrap/fork/ignore: Use as inspiration only.
Reason: We need product-specific output, not a generic Git MCP server.
Next action: Build a narrow read-only MCP server around MergeLearn core logic.
