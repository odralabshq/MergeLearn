# Design review: education/revision core and proposed refinements

Audience: the next coding agent working on MergeLearn.
Author: reviewing agent, grounded in the current `/home/adam/mergeLearn` source.
Scope: assess current state, judge MVP quality, and propose how to make the
core education/revision experience the best part of the product. Incorporates
two user ideas: (1) repo tips, (2) solvable fill-in-the-blank code puzzles.

## Verdict first

The repository is in good structural shape as an MVP. The deterministic core,
privacy model, schema contract, CLI/MCP/CI surfaces, and tests are solid and
honest.

But measured against the product's stated core — helping developers learn and
revise while checking AI code — the education layer is the weakest part and is
currently not real. The "Learning self-check" section is static, hardcoded,
and not derived from the diff. So today the product delivers good change
understanding but only token "learning."

Recommendation: keep the architecture, and make the education layer genuinely
diff-grounded before claiming the learning promise. The two user ideas are the
right direction. Build them deterministic-first, privacy-first, and opt-in for
anything that touches source.

## 1. Current state, grounded in the code

What is genuinely good:

- Deterministic Git-first core with a clean `ChangeContext` Zod contract.
- Honest privacy model: read-only Git, opt-in raw diff/snippets, redaction,
  `MERGELEARN_ALLOWED_ROOTS`, basename-only `repoPath`.
- Shared core behind CLI, MCP, and advisory CI. Good separation.
- Real tests (58), golden Markdown, fixture evals, security tests.
- File classification (`src/core/classify.ts`) and nearby-test/sibling context
  (`src/core/repoContext.ts`) already provide useful raw material for education.

The core gap (this is the important finding):

- The "Learning self-check" is NOT real. In `src/core/renderMarkdown.ts`
  section 7 (lines ~130-136) the three questions and answers are hardcoded
  string literals. They do not read the diff, the files, or the risk hotspots.
- One answer literally says "deterministic semantic inference is not implemented
  yet." That is honest, but it means the product's stated core — learning and
  revision — is currently a placeholder.
- The self-check is rendered inline in Markdown with no backing schema field, so
  it is not in `ChangeContext`, not in JSON output, not testable, and not
  reusable by MCP/CI consumers. Every other section has structured backing; this
  one does not. That is a design smell, not just a content gap.

Conclusion: the change-understanding half of the product is MVP-ready. The
education/revision half is not yet built. The user's two ideas are the right
way to build it.

## 2. The unlocking refactor: make education a structured contract

Do this before either feature idea. It is small and it is what makes the rest
testable.

Today the self-check is inline Markdown strings. Promote it to a real field on
`ChangeContext` so it is in JSON, MCP structured output, and golden tests, just
like `riskHotspots` and `blastRadiusHints`.

Proposed schema additions in `src/core/schema.ts`:

```ts
export const selfCheckQuestionSchema = z.object({
  id: z.string().min(1),
  kind: z.enum(['concept', 'cloze', 'multiple-choice', 'repo-tip']),
  prompt: z.string().min(1),
  // For cloze/MCQ: the exact expected answer for deterministic checking.
  answer: z.string().min(1),
  // For multiple-choice only.
  choices: z.array(z.string().min(1)).optional(),
  // Where this question came from, for grounding/trust.
  evidence: z.string().min(1),
  difficulty: z.enum(['easy', 'medium', 'hard']).default('easy'),
});

// Add to changeContextSchema:
//   selfCheck: z.array(selfCheckQuestionSchema),
//   repoTips: z.array(repoTipSchema),
```

Why this matters:

- Questions become verifiable in tests (golden + unit), not free text.
- MCP agents can quiz a human with structured Q/answer pairs.
- The Markdown renderer just renders the field; it stops inventing content.
- Education becomes a first-class output, consistent with the rest of the design.

Generate questions in a new `src/core/selfCheck.ts` module from existing
evidence (changed files, risk hotspots, repoContext), keeping the renderer dumb.

## 3. Idea 1: repo tips (good, low-risk, build first)

The idea "view tips about a repo" is a strong fit and the safest of the two. It
extends what `classify.ts` and `repoContext.ts` already compute, and it does not
require exposing changed source.

Make tips deterministic and evidence-backed, exactly like risk hotspots. Each
tip should cite the file that proves it, so it stays trustworthy and never
invented.

Good starter tips (all derivable from data already collected):

- Test framework: "This repo uses Vitest" (evidence: `vitest.config.ts`).
- Package manager: "Dependencies are managed by npm" (evidence: `package-lock.json`).
- Test convention: "Tests sit beside source as `*.test.ts`" (evidence: a nearby
  test found by `repoContext`).
- Change-specific tip: "`src/foo.ts` changed and has a sibling test
  `src/foo.test.ts` — run it first" (evidence: repoContext entry).
- Missing-test tip: "`src/bar.ts` changed but no sibling test was found"
  (evidence: repoContext + classify).

Design rules:

- Keep tips diff-relevant or onboarding-light. Do not drift into a generic
  repo explainer; that dilutes the change-understanding focus.
- Every tip carries `evidence`. No tip without a file/data source behind it.
- Tips are deterministic and safe to show by default (they name files, not
  source contents), so they can live in the default packet.

Put generation in `src/core/repoTips.ts`, add `repoTips` to the schema, render
a "Repo tips" section, and add unit + golden tests.

## 4. Idea 2: fill-in-the-blank code puzzles (good, but privacy-gated)

The "easier-than-leetcode" cloze idea is the strongest education mechanic here,
because a fill-in-the-blank forces real comprehension of the change. It is also
the idea with the sharpest design tension, so build it second and carefully.

Recommended shape for the MVP: deterministic cloze and multiple-choice, derived
from the diff. No code execution, no graded challenges, no sandbox.

How to generate deterministically (no AST needed):

- Tokenize an added/changed line with a simple identifier regex (language-
  agnostic, good enough for MVP; do not build a parser).
- Pick ONE meaningful identifier to blank: prefer the symbol the diff is about
  (a function being called, a variable being assigned, a changed name). The
  blanked token IS the answer, so exact-match checking is trivial and reliable.
- For multiple-choice, draw distractors from other identifiers in the same file.

Example rendered puzzle:
- "Fill the blank: `const total = ____(items)`" — answer: `sum`
  (evidence: `src/cart.ts:42`).

### The privacy rule that must not be missed

A blanked line is still source code. Therefore puzzles MUST ride the existing
snippet gate, not be on by default:

- Only generate when `--snippets` / `includeSnippets: true`.
- Bound by the same `maxSnippets` / `maxSnippetLines` limits.
- Redact BEFORE blanking, and NEVER choose a secret/redacted token as the blank.
  The `answer` field would otherwise leak the very value redaction removed.
- Skip generated, binary, lockfile, minified, and very-long-line content.

### Renderer rule

Do not print the answer next to the blank, or the human never attempts it. Put
puzzle prompts in one block and answers in a separate "Answers" block (or behind
a spoiler marker). The structured `answer` field still carries it for MCP
checking.

## 5. The MCP angle is the real differentiator

This is the part worth emphasizing to whoever builds it. A static Markdown
self-check is fine, but the structured `selfCheck` field unlocks something a
generic AI review tool does not do: an MCP agent can run an interactive quiz.

Flow:

- Agent calls `analyze_branch_diff`, gets structured `selfCheck` questions with
  `answer` fields.
- Agent presents ONE question to the human, withholding the answer.
- Human responds; agent checks against `answer` (exact match for cloze, choice
  index for MCQ) and explains using the question's `evidence`.

This makes MergeLearn an interactive tutor over the actual change, not a report.
It directly serves "learn while checking AI-generated code." Keep the checking
deterministic (exact/normalized string match) so it works without an LLM, and
let an optional LLM layer add explanation later. No new MCP tool is required;
the data already rides on the existing analyze tools.

## 6. Recommended build order

1. Refactor: add `selfCheck` to the schema; move generation to `selfCheck.ts`;
   make the renderer render the field. Update golden + add unit tests. (Closes
   the honesty gap; everything else builds on it.)
2. Repo tips: `repoTips.ts`, schema field, render section, evidence-backed,
   default-safe. Tests + golden.
3. Concept self-check generation from diff/risk/repoContext (no source needed):
   e.g. "Which changed file has no nearby test?", answer derived from data.
4. Cloze/MCQ puzzles behind the snippet gate, redaction-safe, answers separated
   in the renderer. Tests including a redaction-leak guard.
5. Optional LLM explanation layer over grounded Q/A, opt-in, after the above.

Each step is one small reviewable PR with `npm run check && npm test` green.

## 7. Scope guardrails (what NOT to do)

- Do not make any of this a hard merge gate. Education stays advisory.
- Do not build a code-execution sandbox or graded "challenge" system for the
  MVP. Cloze + MCQ with exact-match checking is enough and far cheaper.
- Do not write a real parser/AST for puzzle generation yet. A regex tokenizer is
  good enough; only reach for tree-sitter if the regex approach proves too noisy
  in dogfood.
- Do not put puzzles (blanked source) in the default packet. They ride the
  snippet opt-in gate.
- Do not let an LLM generate questions before the deterministic path exists; the
  product's trust model is grounded determinism first.
- Do not let repo tips drift into a generic repo explainer. Keep them
  diff-relevant or light onboarding, always evidence-backed.

## 8. Risks to watch

- Privacy regression: the `answer` field on a cloze puzzle is the most likely
  place to leak a redacted value. Add an explicit test that a secret token is
  never selected as a blank and never appears in `answer`.
- Noise: bad puzzles erode trust faster than no puzzles. Prefer generating fewer,
  higher-quality questions; cap counts and skip lines that don't tokenize well.
- Answer-visible-in-prompt: the current static section prints answers inline.
  The new renderer must separate prompts from answers or the quiz is pointless.
- Determinism drift: keep generation stable for the same diff so golden tests
  stay meaningful (sort candidates, pick deterministically, no randomness).

## 9. Bottom line for the next agent

- The repo is a good MVP for change understanding and is safe to keep building on.
- The education/revision core is the real gap: it is currently static and not
  diff-grounded. Fix that first by promoting `selfCheck` to the schema.
- Both user ideas are worth building. Repo tips first (low risk, default-safe,
  reuses existing data). Fill-in-the-blank puzzles second (high learning value,
  but must ride the snippet privacy gate and be redaction-safe).
- The highest-leverage payoff is the interactive MCP quiz over structured
  questions — that is what turns MergeLearn from "a report" into "a tutor over
  the actual change," which is the product's stated reason to exist.

