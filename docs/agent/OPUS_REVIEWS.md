# OPUS_REVIEWS

## Review 1: Phase 0 architecture critique
Date: 2026-06-19
Reviewer model: claude-opus-4.8 (custom Opus/Kiro route)
Checkpoint: after repo inspection, OSS research, and smallest-MVP architecture proposal.
Prompt: docs/agent/opus_prompts/phase0_architecture_review.md

Inputs reviewed: ARCHITECTURE.md, DECISIONS.md (ADR-0001..0004), ROADMAP.md,
TEST_PLAN.md, RESEARCH_NOTES.md, AGENT_STATE.md, HANDOFF.md, package.json,
long_running_agent_manual_mergelearn.md.

### Summary judgment
The direction is sound: local-first, deterministic-before-LLM, CLI-before-MCP,
advisory-not-gate. The docs are thorough. The main weaknesses are (a) the core
data contract is undefined, (b) the diff-collection design leans on the wrong
primary source, (c) security of git invocation and report redaction is
under-specified for an MCP tool taking agent-controlled input, and (d) the build
order proves the commodity part first and the differentiator last.

### Ranked recommendations

1. Define the ChangeContext schema now (highest leverage).
   Everything (classifier, risk engine, renderer, CLI, MCP) depends on this type
   and it does not exist yet. It is the real Phase 0 deliverable. Author it as a
   Zod schema (zod is already a dependency) so CLI and MCP share one validated
   contract and parallel work can proceed against a stable interface. Include:
   per-file status, old/new path (rename), binary flag, additions/deletions,
   detected language/category, hunks (optional), and a top-level diff-scope
   descriptor. Decide and document exactly what "current changes" means:
   staged vs unstaged vs untracked vs working-tree-vs-HEAD vs ref range. This
   ambiguity is a correctness landmine; pick explicit modes and name them.

2. Invert the diff-collection design (ADR-0004 is backwards).
   Git plumbing is authoritative for the metadata that matters; diff-text parsing
   is not. Use `git diff --name-status -M --numstat` (plus `-z` for safe path
   handling) as the primary source for file status, renames, binary flags, and
   line counts. Use parse-git-diff only for hunk bodies, and only when a feature
   actually needs them (symbol mapping, Phase 4). parse-git-diff is a pre-1.0
   0.0.20 package on the critical path; demote it to optional/secondary or drop
   it from the first slice entirely. This removes a fragile dependency and gives
   correct renames/binaries for free.

3. Lock down git invocation security before MCP exists.
   The MCP server takes agent-controlled repo path, refs, and focus paths. Decide
   now: spawn git via execFile/spawn with argument arrays (never shell:true),
   separate refs from paths with `--`, validate refs against an allowlist pattern
   to block argument injection (e.g. `--upload-pack=...`), whitelist read-only git
   subcommands so no mutation is reachable, and confine repo path to prevent
   traversal outside an allowed root. Add `-c core.quotepath=false` for stable
   path output. These are cheap now and expensive to retrofit.

4. Redact secrets in the deterministic report, not just LLM prompts.
   Privacy rules currently scope redaction to "future LLM prompts," but a diff
   that adds an API key gets rendered into the Markdown packet and written to disk
   today. Apply secret scanning/redaction to the deterministic render path. Adopt
   a Secretlint-style scan (Repomix already demonstrates this) rather than rolling
   regexes. Define the default report output location and recommend gitignoring it.

5. Reorder so the differentiator is testable before the commodity is polished.
   The deterministic MVP (changed files, risk flags, review order) is exactly what
   every diff tool produces; the actual wedge (learning self-check, understanding)
   is deferred to Phase 6/LLM. As planned, you prove the undifferentiated part
   first. Pull a thin, deterministic/templated slice of the self-check and
   "why it matters" framing forward into Phase 2 so the unique value is exercised
   early. Also move dogfooding (currently Phase 8) much earlier; run the tool on
   its own changes as soon as the deterministic packet renders. Note the bootstrap
   trap: this repo has zero commits, so the very first `analyze` run hits the
   no-HEAD path. Handle empty-repo/no-HEAD explicitly.

6. Restructure the test strategy to avoid brittleness.
   Separate concerns: assert exact values on the structured ChangeContext (data
   layer), and snapshot only the final Markdown render. Snapshotting packets as a
   whole will break on every wording tweak. Build fixtures as programmatically
   initialized temp repos (init + commits in a tmpdir via a test helper) or git
   bundles, not nested git repos checked into the project (the outer repo will
   fight them). Add explicit git failure-mode tests: no commits, detached HEAD,
   empty diff, binary files, renames, CRLF/line-ending differences (relevant on
   WSL/Windows), and submodules. Add one contract test asserting CLI and MCP
   return identical ChangeContext for the same input, since "shared core" is the
   central claim and is otherwise untested. Pin locale/ordering for determinism.

7. Cut the risk taxonomy from 15 categories to ~5 high-precision ones.
   Path-based heuristics for auth/payments/migrations will be noisy and
   repo-specific. An advisory tool that over-flags loses trust fast, and trust is
   the whole product. Start precision-over-recall with a small set (e.g. auth
   paths, dependency manifest changes, prod-code-without-test, deleted tests,
   migration/schema files), make every flag cite evidence, and make categories
   configurable per repo. Expand only when fixtures show a category earns its keep.

8. Define a measurable usefulness bar.
   The TEST_PLAN rubric ("compact, grounded, honest, concrete") is qualitative.
   Without a measurable target you cannot tell whether you built the differentiated
   thing or another summarizer. Define a small scored eval over the fixtures
   (e.g. required summary facts present, expected risk categories hit, no
   hallucinated files, length under a cap) and gate milestones on it.

### Things judged correctly / keep as-is
- Local-first, no-LLM-capable baseline (ADR-0002): correct and the right risk posture.
- CLI before MCP (ADR-0003 + ROADMAP): correct; MCP is a thin wrapper over core.
- Deferring tree-sitter/ast-grep/Semgrep/SCIP/LSIF: correct, well-justified in
  RESEARCH_NOTES; keep them as documented extension points only.
- Advisory framing and precise copy (ADR-0001): correct; protects against
  overclaiming bug-finding guarantees.

### Overbuilt / watch
- Eight process docs + ADRs before any product code is heavy. It matches the
  manual's Phase 0, but keep the doc-to-code ratio from inverting. The operating
  manual is scaffolding, not the product.
- ARCHITECTURE.md presents 7 components as co-equal; only ~4 are MVP (collector,
  classifier, renderer, CLI). Mark the rest explicitly as deferred so they don't
  pull scope forward.

### Accepted / rejected
Accepted:
- Item 1: implemented `src/core/schema.ts` Zod schemas and made `ChangeContext` types infer from them.
- Item 2: updated ADR-0004 and code so Git `name-status`/`numstat` metadata is primary; `parse-git-diff` is secondary for hunks.
- Item 3: implemented read-only Git command whitelist, `execFile` argument arrays, `core.quotepath=false`, `--` separators, and safe ref validation.
- Item 4: added deterministic raw-diff redaction and documented privacy model update.
- Item 5: accepted; ROADMAP now pulls deterministic self-check/dogfood earlier.
- Item 6: accepted; TEST_PLAN updated and first temp-repo tests exist.
- Item 7: accepted as guidance; risk engine remains intentionally small/high precision.
- Item 8: accepted; eval rubric automation remains a follow-up.

Rejected: none. Deferred portions are listed as follow-up tasks below.

### Follow-up tasks created
- [x] Author ChangeContext Zod schema + diff-scope mode enum (item 1).
- [x] Update ADR-0004 to plumbing-primary, parse-git-diff-secondary (item 2).
- [x] Add ADR for git-invocation security model (item 3).
- [x] Add redaction requirement to ARCHITECTURE.md privacy model (item 4).
- [x] Update ROADMAP to pull a deterministic self-check slice into Phase 2 and dogfooding earlier (item 5).
- [x] Rewrite TEST_PLAN test layering and add first git failure/security cases (item 6 partial).
- [ ] Add no-HEAD, empty diff, binary, CRLF, detached HEAD, and submodule tests.
- [ ] Add CLI/MCP shared-contract test after MCP server exists.
- [ ] Define and automate scored eval rubric over fixtures (item 8).

## Review 2: Post-MVP slice critique
Date: 2026-06-20
Reviewer model: claude-opus-4.8 (custom Opus/Kiro route)
Prompt: docs/agent/opus_prompts/post_mvp_slice_review.md
Raw log: docs/agent/opus_reviews_post_mvp.log

### Summary judgment
Opus found the MVP slice direction sound but flagged five risks: substring-based test pairing false negatives, shallow redaction guarantees, brittle untracked diff handling and `/dev/null`, missing repoPath confinement, and binary rather than scored eval reporting.

### Accepted and acted now
- Fixed substring-based test pairing in `src/core/risk.ts` by using same-directory exact stem matching.
- Added regression coverage for short/common stem collisions in `tests/core/risk.test.ts`.
- Replaced `/dev/null` with `os.devNull` in untracked-file synthetic diffs.
- Stopped using `tracked.stdout.includes()` to infer untracked files; porcelain status now marks `isUntracked`.
- Added coverage for an untracked file whose path appears in another diff body.
- Broadened best-effort redaction patterns and added a redaction matrix before LLM enhancement ships diffs upstream.

- Added repoPath validation and optional `MERGELEARN_ALLOWED_ROOTS` confinement.
- Converted fixture eval from all-or-nothing checks to a reported total/passed/score/failed object.
- Added deleted-production-file and large-diff risk signals.

### Accepted but deferred
- Consider minimizing absolute repoPath in structured output. (Implemented by returning basename-only `repoPath`; internal operations still use validated absolute path.)
- Add submodule handling test/decision.

### Explicitly not changed now
- Split MCP semantics so `analyze_current_changes` is working-tree-only and `analyze_branch_diff` owns `baseRef`/`headRef` branch comparisons.
- Kept hunk fields in the contract for now. Rationale: upcoming LLM/context work is expected to use hunk evidence; remove later if still unused.

### First recommendation
The first recommendation was to fix test-pairing false negatives. This was completed before further scope expansion.

## Review 3: Follow-up MVP critique after context/dependency/snippet slices
Date: 2026-06-20
Reviewer model: claude-opus-4.8 (custom Opus/Kiro route)
Prompt: docs/agent/opus_prompts/followup_mvp_review.md
Raw log: docs/agent/opus_reviews_followup_mvp.log

### Top reviewer concerns
1. Source snippets were default-on despite the privacy model; make them opt-in like raw diff and guard symlink reads.
2. Branch-diff snippets would read the working tree rather than the target ref; skip snippets for branch diffs until ref-aware extraction is implemented.
3. Risk heuristics can over-fire, especially prod-code-without-test and unknown-language files.
4. Renderer still needs output caps and Markdown escaping for tables/fences.
5. MCP tools overlap because `analyze_current_changes` accepts `baseRef` while `analyze_branch_diff` also exists.

### Actions taken immediately
- Made source snippets opt-in through CLI `--snippets`, MCP `includeSnippets`, and core `includeSnippets`.
- Left branch-diff source snippets disabled for now.
- Added realpath containment before snippet file reads so symlinks outside the repo are skipped.
- Added tests for opt-in snippet extraction, branch-diff snippet skipping, and out-of-repo symlink skipping.

### Accepted but deferred
- Tighten prod-code-without-test using existing repo tests from `repoContext`.
- Cap/escape Markdown risk/blast/context sections more consistently.
- Split MCP semantics so `analyze_current_changes` is working-tree-only and `analyze_branch_diff` owns branch comparisons.
- Add docs-only/LICENSE negative eval.
- Implement ref-aware branch-diff snippets using `git show` only if snippets remain valuable.

## Review 4: Packaging checkpoint review
Date: 2026-06-20
Reviewer model: claude-opus-4.8 (custom Opus/Kiro route)
Prompt: docs/agent/opus_prompts/packaging_checkpoint_review.md
Raw log: docs/agent/opus_reviews_packaging_checkpoint.log

### Verdict
Reviewer judged the local-first MVP solid and scoped correctly, but called out one source-leak bug and several security/default hardening gaps before private dogfood.

### Must-fix items
1. Hunk `context` leaked source-like hunk headers regardless of snippet/raw-diff opt-in.
2. Ref validation and allowed-root security guards needed direct tests.
3. MCP default allowed any readable repo path when `MERGELEARN_ALLOWED_ROOTS` was unset.
4. Blast-radius low-confidence wording existed in structured data but was not rendered in Markdown.
5. Error/traversal paths needed tests: non-git MCP repo, symlink snippet guard, scope guards.

### Actions taken
- Dropped hunk `context` from default `ChangeContext` hunk output.
- Added dedicated ref validation tests for unsafe ref patterns.
- Added dedicated allowed-root tests.
- Added MCP warning when `MERGELEARN_ALLOWED_ROOTS` is unset.
- Added MCP non-git repo error test.
- Kept and verified symlink snippet containment coverage.
- Rendered blast-radius `reason` in Markdown so low-confidence caveats reach humans.

### Nice-to-haves accepted
- Added LICENSE file.
- Marked package private for private dogfood safety.
- Kept package tarball constrained to dist and public docs.

### Deferred
- Centralized version metadata.
- Thicker MCP handshake smoke.
- Blast-radius cost caps beyond current compact packet bounds.
- Deeper semantic import resolver, explicitly avoided as scope creep.

## Review 5: Structured self-check post-implementation review
Date: 2026-06-21
Reviewer model: claude-opus-4.8 (custom Opus/Kiro route)
Raw log: docs/agent/opus_reviews_selfcheck_post.log

### Verdict
Reviewer judged the structured education slice strong and well-scoped: shared `finalizeContext`, evidence on every generated item, snippet gating, and prompt/answer separation are the right local-first shape.

### Must-fix items
1. Do not commit `docs/agent/AUTOLOOP_STATE.json`; it is machine-specific scratch state and contains absolute local paths.
2. Prevent username/path-token leakage in snippet-derived MCQ choices.
3. Gate cloze/MCQ generation to real source-code languages; avoid Markdown/JSON/YAML/prose trivia.

### Actions taken
- Added `docs/agent/AUTOLOOP_STATE.json` to `.gitignore` and left it unstaged.
- Gated snippet-derived cloze/MCQ generation to TypeScript/JavaScript/Python/Go/Rust/Java/Ruby source files only.
- Added contextual token deny-listing for environment usernames, file-path segments, and path-like line literals.
- Added deterministic choice shuffling so the correct answer is not always first.
- Replaced all exact identifier occurrences in cloze prompts so the answer is not leaked later in the same line.
- Preferred same-snippet distractors before global snippet tokens, and skipped weak MCQ choices.
- Added tests for non-code snippet skipping, answer-leak prevention, shuffled choices, and username/path token exclusion.
- Re-ran dogfood on mergeLearn, `/home/adam/startup/hermes-app`, a public `octocat/Hello-World` clone, and a synthetic TypeScript repo.

### Deferred
- AST/tree-sitter semantic puzzles remain out of scope for this local-first deterministic slice.
- PR comment mutation remains out of scope; current CI mode is advisory artifact output.
