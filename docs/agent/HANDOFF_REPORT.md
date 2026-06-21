# MergeLearn handoff report: work done, review, and proposed next steps

Purpose: a standalone report to hand to the next agent. It covers (1) what was
done in this session, (2) a review of the current design with focus on the
education/revision core, and (3) concrete proposed next steps.

Repo: `/home/adam/mergeLearn` (package `mergelearn`). Product: a local-first,
Git-first, MCP-first assistant that helps developers understand AI-assisted code
changes. Advisory and educational, not a merge blocker.

Full detail for the proposals lives in `docs/agent/DESIGN_REVIEW_EDUCATION.md`.
This report is the summary to read first.

## 1. What was done this session

- Wrapped the private-dogfood MVP: blast-radius search cost cap (max 25 changed
  source files, tracked-file-only), centralized package version constant with a
  regression test, and a thicker `smoke:bin` that exercises CLI JSON, Markdown
  snippets, branch diff, and MCP tool listing.
- Added README setup instructions for CLI use, MCP server use, and advisory CI
  (including a GitHub Actions example that uploads the packet as a non-blocking
  artifact).
- Registered MergeLearn as a Hermes MCP server (`mergelearn`) and dogfooded it:
  `hermes mcp test mergelearn` discovers both tools, and fresh Hermes sessions
  analyzed `/home/adam/startup/hermes-app` for working-tree and branch-diff.
- Wrote a standalone repo/product briefing at `docs/AGENT_REPO_BRIEFING.md`.
- Wrote the education-core design review at
  `docs/agent/DESIGN_REVIEW_EDUCATION.md` and linked it from the entry-point docs.

Verification (all green this session):
- `npm run check` (typecheck)
- `npm test` (58 tests)
- `npm run smoke:bin`
- `npm pack --dry-run`

## 2. Design review summary

### Verdict
The repo is a good MVP for change understanding and is safe to keep building on.
The deterministic core, privacy model, schema contract, CLI/MCP/CI surfaces, and
tests are solid and honest.

The weak point is the product's stated core: education/revision. It is currently
not real.

### The key finding
The "Learning self-check" section in `src/core/renderMarkdown.ts` (section 7,
lines ~130-136) is three hardcoded question/answer strings. They are NOT derived
from the diff, files, or risk hotspots. One answer literally says "deterministic
semantic inference is not implemented yet."

It is also rendered inline with no backing schema field, so it is not in
`ChangeContext`, not in JSON, not in MCP structured output, and not testable.
Every other packet section has structured backing; this one does not.

So today the product delivers good change understanding but only placeholder
learning.

### On the two product ideas

Idea 1 — repo tips: good, low-risk, build first. Make them deterministic and
evidence-backed (each tip cites the file that proves it), reusing data already
computed by `classify.ts` and `repoContext.ts` (test framework, package manager,
test conventions, missing-test warnings). Safe to show by default because they
name files, not source contents. Do not let them drift into a generic repo
explainer.

Idea 2 — fill-in-the-blank puzzles: strong learning value, but privacy-gated.
A blanked line is still source, so puzzles must ride the existing `--snippets`
opt-in gate, stay bounded, and be redaction-safe. Critical rule: redact before
blanking and never select a secret/redacted token as the blank, or the `answer`
field leaks the value redaction removed. Deterministic cloze + multiple-choice
with exact-match checking is enough for the MVP; no AST, no code execution, no
graded challenge system. The renderer must separate prompts from answers.

### The real differentiator
The structured `selfCheck` field lets an MCP agent run an interactive quiz over
the actual change: present one question, withhold the answer, check the human's
response against `answer`, explain using `evidence`. That turns MergeLearn from
"a report" into "a tutor over the change" — which is its reason to exist. No new
MCP tool needed; data rides the existing analyze tools.

## 3. Proposed next steps (build order)

Each step is one small, reviewable PR with `npm run check && npm test` green.
Do them in order; step 1 unlocks the rest.

1. Structured self-check refactor (do first; closes the honesty gap).
   - Add `selfCheckQuestionSchema` and a `selfCheck` array to
     `changeContextSchema` in `src/core/schema.ts`. Suggested fields: `id`,
     `kind` (`concept | cloze | multiple-choice | repo-tip`), `prompt`,
     `answer`, optional `choices`, `evidence`, `difficulty`.
   - Generate questions in a new `src/core/selfCheck.ts` from existing evidence
     (changed files, risk hotspots, repoContext). No source needed for concept
     questions.
   - Make `renderMarkdown.ts` render the field instead of hardcoded strings, with
     prompts and answers in separate blocks.
   - Update the golden Markdown test and add unit tests for generation.

2. Repo tips (low-risk, default-safe).
   - New `src/core/repoTips.ts`, add `repoTips` to the schema, render a "Repo
     tips" section. Every tip carries `evidence`. Tests + golden update.

3. Concept self-check questions from diff/risk/repoContext.
   - e.g. "Which changed file has no nearby test?" with the answer derived
     deterministically from data. Tests.

4. Fill-in-the-blank cloze/MCQ puzzles (privacy-gated).
   - Generate only when `includeSnippets` is true; bound by `maxSnippets` /
     `maxSnippetLines`. Regex tokenizer (no AST). Redact before blanking; never
     blank a secret/redacted token. Add a redaction-leak guard test.

5. Optional LLM explanation layer (opt-in, after the above).
   - Use it only to explain grounded Q/A, never to invent questions before the
     deterministic path exists.

## 4. Scope guardrails

- Keep all of this advisory. Do not turn it into a merge gate.
- No code-execution sandbox or graded challenge system for the MVP.
- No parser/AST for puzzles yet; regex is enough. Reach for tree-sitter only if
  dogfood shows the regex approach is too noisy.
- Puzzles (blanked source) never appear in the default packet; they ride the
  snippet opt-in gate.
- Deterministic generation first; LLM only as an optional later layer.
- Repo tips stay diff-relevant or light onboarding, always evidence-backed.

## 5. Top risks to watch

- Privacy regression: the cloze `answer` field is the most likely place to leak
  a redacted value. Test that a secret is never blanked and never appears in
  `answer`.
- Noise: bad questions erode trust faster than none. Generate fewer, higher
  quality; cap counts; skip lines that don't tokenize cleanly.
- Answers visible in the prompt: the new renderer must separate prompts from
  answers or the quiz is pointless.
- Determinism drift: keep generation stable for the same diff (sort candidates,
  pick deterministically, no randomness) so golden tests stay meaningful.

## 6. Where to start

1. Read `docs/agent/AGENT_STATE.md`.
2. Read `docs/AGENT_REPO_BRIEFING.md` for the full repo/product picture.
3. Read `docs/agent/DESIGN_REVIEW_EDUCATION.md` for the detailed proposals
   (schema sketch, generation approach, MCP quiz flow).
4. Begin with step 1 above (structured `selfCheck`).

Pending in git: 5 local commits on `main` are not yet pushed to `origin/main`
(briefing, Hermes MCP dogfood note, README setup/CI, education review, doc
links). This report adds one more. Push when ready to share with the other agent.

