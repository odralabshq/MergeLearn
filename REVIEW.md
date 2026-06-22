# REVIEW.md

## What matters in this repository
- Preserve MergeLearn's local-first and privacy-preserving behavior. Do not introduce external source-code transmission unless it is explicitly opt-in, documented, and tested.
- Keep the product advisory and educational by default. Do not turn risk findings, self-checks, or MCP output into hard merge blockers without an explicit product decision.
- Keep CLI and MCP behavior aligned through the shared deterministic core. Avoid duplicate analysis logic in entrypoints.
- Treat raw diffs, source snippets, absolute repo paths, credentials, and user/path tokens as sensitive review areas.
- Prefer small, evidence-grounded heuristics over broad LLM-style judgments. Every recommendation should point to concrete Git/repo evidence.
- Maintain the public `ChangeContext` schema contract and update Markdown, JSON, MCP, docs, and tests together when it changes.

## Severity calibration
- Critical: token/secret exposure, unintended network transmission of private code, write-capable Git behavior in analyzer/MCP paths, repo allowlist bypass, symlink/path traversal exposure, or incorrect license/copyright changes.
- Warning: missing tests for CLI/MCP/schema/privacy changes, stale docs for user-visible commands, overly broad ref validation, noisy risk heuristics, uncapped expensive repository scans, or self-check answers that leak source/secrets before the answer key.
- Nit: wording, formatting, or minor Markdown structure when tooling or existing style already handles it.
- Do not flag formatting-only differences when TypeScript, markdown, or package tooling already enforces them.

## Verification expectations
- TypeScript changes should pass `npm run check` and relevant Vitest tests.
- CLI, MCP, schema, Markdown-rendering, privacy, or package metadata changes should run `npm test` and `npm run smoke:bin` unless the change is clearly docs-only.
- Packaging/public-surface changes should run `npm pack --dry-run` and verify expected docs/files are included.
- Privacy-sensitive changes need tests for redaction, snippet bounds, safe answer generation, path handling, or MCP root confinement as applicable.
- New or changed user-facing behavior should update `README.md`, `docs/MERGELEARN_FULL_GUIDE.md`, `docs/CLI_USAGE.md`, or `docs/MCP_SETUP.md` as appropriate.

## Review focus
- Check whether changed heuristics are deterministic, bounded, and backed by evidence.
- Check whether Markdown and structured JSON/MCP outputs stay consistent.
- Check whether examples use safe refs; resolve expressions like `HEAD~1` to SHAs when needed.
- Check whether docs distinguish current functionality from future/product-roadmap ideas.
- Check whether tests cover both useful output and low-noise/false-positive behavior.

## Kilo behavior note
Kilo reads `REVIEW.md` from the pull request or merge request base branch, not from the feature branch. If this file is disabled, missing, empty, unreadable, or truncated, Kilo falls back to built-in review guidance.