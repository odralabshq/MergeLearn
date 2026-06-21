# Structured self-check implementation plan

Updated: 2026-06-21T01:16:06+02:00
Status: implemented, reviewed, verified, and ready for local/private dogfood.

## Read this first

Goal: turn MergeLearn's placeholder learning section into a real, structured,
diff-grounded education layer without weakening the local-first privacy model.

This plan implements the deep research report's core recommendation in the
smallest complete product slice:

- `ChangeContext.selfCheck`: structured questions with evidence, provenance,
  privacy, grading, and UI metadata.
- `ChangeContext.repoTips`: default-safe, evidence-backed repo/change tips.
- Deterministic question generation from existing files, risks, blast-radius
  hints, repo context, and optional redacted snippets.
- Markdown rendering that separates prompts from answers.
- CLI/MCP propagation through existing analyze paths.
- Tests for generation, rendering, transport, determinism, and redaction leaks.

No LLM layer, AST parser, code execution sandbox, PR-comment posting, or remote
source upload belongs in this slice.

## Dependency-aware order

1. Schema and types.
2. Deterministic generators.
3. Core `collectChangeContext` integration.
4. Markdown rendering.
5. CLI/MCP contract checks.
6. Fixture/eval updates and docs.
7. Dogfood and Opus 4.8 review.

## Acceptance criteria

- JSON/MCP structured output includes `selfCheck` and `repoTips`.
- Default output contains useful non-source questions and repo tips.
- Snippet-derived cloze/MCQ appears only when snippets are enabled.
- A redacted/secret-like token never becomes a cloze answer.
- Answers are not printed immediately under each question in Markdown.
- Output is deterministic across repeated runs for the same diff.
- Full suite passes: `npm run check && npm test && npm run smoke:bin && npm pack --dry-run`.

## Implementation slices

### Slice 1: structured contract and generators

Files:
- `src/core/schema.ts`
- `src/core/types.ts`
- `src/core/selfCheck.ts`
- `src/core/repoTips.ts`
- `tests/core/selfCheck.test.ts`
- `tests/core/repoTips.test.ts`

Work:
- Add `evidencePointerSchema`, `selfCheckQuestionSchema`, `repoTipSchema`.
- Add `selfCheck` and `repoTips` to `changeContextSchema`.
- Generate stable questions from files, risks, blast hints, repo context.
- Generate repo tips from dependency/config/test-convention evidence.
- Include privacy/provenance metadata in every generated item.

Tests:
- Deterministic ordering.
- Question evidence is present.
- Default questions do not contain source snippets.
- Repo tips are evidence-backed and bounded.

### Slice 2: core integration and renderer

Files:
- `src/core/diffCollector.ts`
- `src/core/renderMarkdown.ts`
- `tests/core/diffCollector.test.ts`
- `tests/core/renderMarkdown.test.ts`
- `tests/golden/change-packet.md`

Work:
- Call generators after risks/blast/context/snippets are computed.
- Render self-check prompts and answers in separate sections.
- Render repo tips as a compact default-safe section.

Tests:
- Golden packet updated.
- Answers appear in a separate answer key, not inline under prompts.
- JSON context validates with new arrays.

### Slice 3: snippet-gated cloze/MCQ

Files:
- `src/core/selfCheck.ts`
- `tests/core/selfCheck.test.ts`
- `tests/core/diffCollector.test.ts`

Work:
- Add conservative identifier tokenizer over already-redacted snippets.
- Generate at most a small number of cloze/MCQ questions from snippets.
- Skip generated/binary/dependency files and secret-like or redacted tokens.
- Mark `privacy.containsSource` and `requiresSnippetsOptIn` correctly.

Tests:
- No cloze questions when snippets disabled.
- Cloze question appears when snippets enabled and safe.
- `[REDACTED]`, secrets, URLs, UUID-like, and high-entropy tokens never become answers.

### Slice 4: CLI/MCP/docs/dogfood

Files:
- `src/cli.ts` only if limits/flags are needed.
- `src/mcp.ts`
- `tests/cli/cli.test.ts`
- `tests/mcp/mcpServer.test.ts`
- `README.md`, `docs/MCP_SETUP.md`, `docs/CLI_USAGE.md`.

Work:
- Keep existing defaults unless a count flag proves necessary.
- Assert MCP structured output includes the new fields.
- Document how an MCP agent can use `selfCheck` interactively.
- Dogfood on `mergeLearn` and at least one Hermes repo.

## Opus 4.8 review checkpoints

Use Opus 4.8/Kiro at two points:

1. Before coding: critique this plan for product scope, privacy leaks, and
   schema shape. Fold accepted corrections into this plan as an addendum.
2. After implementation and local tests: review the diff and packet examples for
   quality, privacy regressions, and over/under-scoping. Verify claims against
   source before changing code.

## Addendum: Opus 4.8 pre-implementation corrections

Opus 4.8 reviewed this plan on 2026-06-21. Accepted corrections:

1. Pin the schema before coding. Use a lean version of the deep-research schema:
   `answer: { value: string; acceptable: string[] }`, `evidence` as an array of
   pointers, `provenance`, `privacy`, `grading`, `difficulty`, and `tags`. Do not
   add a `ui` object in the MVP.
2. Define `repoTipSchema` now: `id`, `category`, `message`, `evidence`, and
   `defaultSafe: true`.
3. Extract shared context finalization in `diffCollector.ts` so both branch-diff
   and working-tree paths receive `selfCheck` and `repoTips`.
4. Cloze + rendered snippets conflict: if Markdown includes snippet-derived
   cloze questions, suppress raw snippet bodies in Section 2 and render a note;
   otherwise the answer is visible above the question.
5. Apply the secret/unsafe-token deny-list to every answer surface: `answer.value`,
   `answer.acceptable`, and `choices`.
6. Treat deep-research pseudocode field names as illustrative only; real risk
   hotspots use `evidence`, not `evidencePath`.
7. Skip weak MCQs rather than fabricating distractors.

Adjusted slice order:

- Slice 1a: schema/types, shared finalizer, empty defaults, renderer graceful path.
- Slice 1b: default-safe generators and repo tips.
- Slice 2: prompt/answer rendering and repo tips section.
- Slice 3: snippet-gated cloze/MCQ plus snippet-body suppression and leak guards.
- Slice 4: MCP/CLI assertions, docs, dogfood.

## Non-goals for this implementation wave

- No external LLM provider integration.
- No AST/tree-sitter/ts-morph parser.
- No interactive terminal UI dependency unless forced by tests.
- No PR comment mutation or GitHub write side effects.
- No public npm publish or remote push without explicit approval.

## Dogfood plan

1. Run on this repo's current working tree.
2. Run on a synthetic fixture with config/dependency/test/source changes.
3. Run on `/home/adam/startup/hermes-app` branch diff if available.
4. Inspect Markdown manually for: concise packet, useful questions, separate
   answers, no unexpected source exposure, no redacted answers.

## Stop conditions

Stop and ask only for:
- remote push/merge/publish;
- secrets or external service credentials;
- production or paid/cost-incurring actions;
- a product decision that changes local-first privacy defaults.

## Final implementation result

Completed on 2026-06-21:

- Added `ChangeContext.selfCheck` and `ChangeContext.repoTips` schemas/types.
- Added deterministic repo-tip and self-check generators.
- Added shared `finalizeContext()` so both working-tree and branch-diff paths populate the new fields.
- Added Markdown sections for repo tips, self-check prompts, and a separate answer key.
- Added snippet-derived cloze/MCQ questions behind the snippet opt-in gate.
- Added code-language gating, username/path-token filtering, deterministic shuffled choices, and prompt answer-leak prevention after Opus review.
- Added CLI/MCP/smoke assertions and generator/privacy regression tests.
- Verification passed: `npm run check && npm test && npm run smoke:bin && npm pack --dry-run`.
- Dogfood passed on mergeLearn, `/home/adam/startup/hermes-app`, public `octocat/Hello-World`, and a synthetic TypeScript code repo.

