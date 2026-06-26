# Spec: MergeLearn Guard — lightweight PR understanding check

## 1. Product goal

**MergeLearn Guard** is an OSS GitHub Action/CLI that adds a lightweight understanding checkpoint to pull requests.

It should answer one question:

> Before this PR is merged, has the author or reviewer actually looked at and understood the important consequences of the change?

It is **not** an AI code reviewer, not a security scanner, and not the full MergeLearn tutor. It is a small PR guardrail that generates a few meaningful questions from the diff and optionally blocks merge until they are answered.

GitHub already supports blocking merges through required status checks, so the product can become blocking by making its GitHub Action job required in branch protection. Required status checks must be successful, skipped, or neutral before protected-branch merges are allowed. ([GitHub Docs][1])

## 2. Positioning

Use this positioning:

> **A PR understanding guardrail for AI-generated code.**

Avoid this positioning:

> “AI code review that catches bugs.”

That market is already crowded with GitHub Copilot Code Review, PR-Agent/Qodo, CodeRabbit, Greptile, Graphite, etc. Copilot and PR-Agent already focus on automated review feedback, while this product should focus on **human understanding before merge**. ([GitHub Docs][2])

## 3. First release scope

### Must have

1. GitHub Action.
2. Local CLI.
3. Diff analysis.
4. Risk/category detection.
5. 2–5 generated questions.
6. Advisory mode.
7. Optional blocking mode.
8. PR-body answer parsing.
9. Markdown job summary.
10. JSON report output.
11. Config file.
12. Deterministic question mode.
13. Optional LLM-enhanced question mode.
14. Test fixtures.
15. Public-repo evaluation script.

### Should have

1. Optional PR comment with questions.
2. Difficulty setting: `easy`, `normal`, `hard`.
3. Category filters: `api`, `tests`, `security`, `data`, `architecture`, `dependencies`, `config`, `ui`.
4. Question quality scoring.
5. Stable question IDs.
6. “Reveal answer/rationale” output after answers are submitted.

### Do not build yet

1. Full web app.
2. User knowledge profile.
3. Spaced repetition.
4. DAG learning dashboard.
5. Organization analytics.
6. GitLab support.
7. GitHub App.
8. Full LLM tutor.
9. Long interactive courses.
10. Automatic bug-fixing.

## 4. Recommended repo name

Good OSS repo names:

* `mergelearn-guard`
* `pr-understanding-check`
* `merge-guard`
* `diffsense-action`
* `pr-quiz-guard`

My recommendation: **`mergelearn-guard`**.

It keeps the relation to the bigger MergeLearn vision but clearly scopes this repo to guardrails.

## 5. User experience

### Advisory mode

Default mode.

On every PR, the action:

1. Analyzes the diff.
2. Generates an understanding packet.
3. Generates 2–5 questions.
4. Writes a Markdown summary to the GitHub Action job summary.
5. Optionally posts a PR comment.
6. Exits successfully.

The user is not blocked.

### Blocking mode

When enabled, the action:

1. Generates a stable question set.
2. Looks for answers in the PR body.
3. Fails the check if answers are missing or insufficient.
4. Passes when required answers are present and deterministic checks pass.

The user answers in the PR description:

```md
<!-- mergelearn:answers:start -->

### MergeLearn Answers

Question set: mlq_8f31c2

Q1: Which exported function changed and what parameter was added?
A1: The `createUser` function in `src/users/service.ts` now accepts `tenantId`.

Q2: Which test or test area should cover this behavior?
A2: The user creation tests in `src/users/service.test.ts`, especially tenant-scoped creation.

Q3: What could break if this change is wrong?
A3: Existing callers that create users without tenant context may fail or create users in the wrong tenant.

<!-- mergelearn:answers:end -->
```

GitHub `pull_request` workflows normally run on opened, synchronize, and reopened events by default, and they can also run when the PR body is edited if configured. That makes PR-body answers a simple first interaction model. ([GitHub Docs][3])

## 6. Why PR body answers first

A GitHub Action is not naturally interactive. The answer channel matters.

Possible answer channels:

| Channel         | Pros                                | Cons                                                  | Recommendation |
| --------------- | ----------------------------------- | ----------------------------------------------------- | -------------- |
| PR body         | Simple, auditable, no extra service | Slightly clunky                                       | **Use first**  |
| PR comment      | Natural conversation UX             | Requires comment permissions and extra event handling | Add optional   |
| Local CLI       | Great for solo use                  | Not obvious in PR review                              | Support        |
| Hosted web page | Best UX                             | Too much for v1                                       | Later          |
| GitHub App      | Best status/comment control         | More setup and hosting                                | Later          |

Use **PR body as the source of truth** for blocking mode. Comments can be convenience output only.

## 7. Install example

```yaml
name: MergeLearn Guard

on:
  pull_request:
    types: [opened, synchronize, reopened, edited, ready_for_review]

permissions:
  contents: read
  pull-requests: read

jobs:
  mergelearn-guard:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0

      - name: Run MergeLearn Guard
        uses: odralabshq/mergelearn-guard@v0
        with:
          mode: advisory
          config: .mergelearn.yml
```

For optional PR comments:

```yaml
permissions:
  contents: read
  pull-requests: read
  issues: write
```

For security, avoid using `pull_request_target` in the default workflow, especially with untrusted code checkout. GitHub’s security guidance warns that privileged triggers such as `pull_request_target` and `workflow_run` can expose repositories to compromise when used with untrusted PR code. ([GitHub Docs][4])

## 8. Config file

File: `.mergelearn.yml`

```yaml
version: 1

mode: advisory # advisory | blocking

trigger:
  min_risk: low # low | medium | high
  max_diff_lines: 1200
  max_files: 30
  skip_draft_prs: true

questions:
  count: 3
  difficulty: normal # easy | normal | hard | adaptive
  require_answers: true
  answer_policy: completion # completion | deterministic | llm
  reveal_answers: after_attempt
  stable_per_commit: true

categories:
  include:
    - api
    - tests
    - dependencies
    - config
    - security
    - data
    - architecture
  exclude: []

blocking:
  fail_if_no_questions: false
  fail_if_answers_missing: true
  fail_if_deterministic_wrong: true
  allow_short_answer_blocking: false
  min_answer_chars: 20

llm:
  enabled: false
  provider: none # none | openai | anthropic | github-models | ollama | custom
  model: ""
  mode: enhance # enhance | generate | grade
  allow_blocking_decisions: false
  redact_secrets: true

output:
  job_summary: true
  pr_comment: false
  markdown_report: true
  json_report: true
  annotations: true

paths:
  ignore:
    - "**/*.lock"
    - "dist/**"
    - "build/**"
    - "coverage/**"
    - "vendor/**"
  high_risk:
    - "src/auth/**"
    - "src/payments/**"
    - "migrations/**"
    - ".github/workflows/**"
    - "**/*.sql"
```

## 9. CLI interface

The GitHub Action should wrap a CLI.

### Analyze a local diff

```bash
mergelearn-guard analyze \
  --base origin/main \
  --head HEAD \
  --config .mergelearn.yml \
  --out .mergelearn/report
```

### Generate questions only

```bash
mergelearn-guard questions \
  --base origin/main \
  --head HEAD \
  --format markdown
```

### Check PR-body answers

```bash
mergelearn-guard check \
  --questions .mergelearn/report/questions.json \
  --answers pr-body.md \
  --mode blocking
```

### Evaluate on public PRs

```bash
mergelearn-guard eval-public-prs \
  --repos honojs/hono,sindresorhus/p-limit,node-fetch/node-fetch \
  --sample 20 \
  --max-diff-lines 1200 \
  --out eval-runs/2026-06-26
```

## 10. Core architecture

```text
GitHub Action
  ↓
CLI wrapper
  ↓
Core analyzer
  ├─ Git diff collector
  ├─ File/language classifier
  ├─ Risk detector
  ├─ Symbol/context extractor
  ├─ Question generator
  ├─ Question ranker
  ├─ Answer parser
  ├─ Answer evaluator
  └─ Report renderer
```

Recommended package layout:

```text
mergelearn-guard/
  src/
    action/
      index.ts
    cli/
      index.ts
      commands/
        analyze.ts
        questions.ts
        check.ts
        eval-public-prs.ts
    core/
      git/
        diff.ts
        changed-files.ts
      analysis/
        language.ts
        risk.ts
        symbols.ts
        impact.ts
        tests.ts
      questions/
        types.ts
        templates.ts
        generate.ts
        rank.ts
        evaluate.ts
      answers/
        parse-pr-body.ts
        grade.ts
      render/
        markdown.ts
        github-summary.ts
        json.ts
      config/
        schema.ts
        load.ts
  fixtures/
  eval-runs/
  docs/
  .github/workflows/
```

## 11. Diff analysis

The first version should use simple, robust Git commands:

```bash
git diff --name-status --find-renames BASE...HEAD
git diff --numstat BASE...HEAD
git diff --unified=80 BASE...HEAD
git log --oneline BASE..HEAD
```

Collect:

```ts
type DiffContext = {
  baseRef: string;
  headRef: string;
  headSha: string;
  files: ChangedFile[];
  commits: CommitSummary[];
  rawDiff: string;
  stats: DiffStats;
};
```

```ts
type ChangedFile = {
  path: string;
  oldPath?: string;
  status: "added" | "modified" | "deleted" | "renamed";
  language: string | null;
  additions: number;
  deletions: number;
  isTest: boolean;
  isConfig: boolean;
  isGenerated: boolean;
  riskTags: RiskTag[];
  changedHunks: DiffHunk[];
};
```

## 12. Risk detection

Risk detection should be deterministic first.

### Risk tags

```ts
type RiskTag =
  | "auth"
  | "permissions"
  | "payments"
  | "database"
  | "migration"
  | "api"
  | "public-contract"
  | "dependency"
  | "config"
  | "ci"
  | "secret"
  | "security"
  | "network"
  | "concurrency"
  | "error-handling"
  | "test-gap"
  | "large-change"
  | "generated-code";
```

### Risk score

```ts
type RiskLevel = "low" | "medium" | "high";
```

Simple scoring:

```text
+3 touches auth/payment/permission/migration/CI/secrets
+2 changes public API/export/schema/config/dependency
+2 changes many files or many lines
+2 modifies code without tests
+1 changes error handling
+1 changes network/database call
-1 docs-only
-1 tests-only
```

Mapping:

```text
0–1 = low
2–4 = medium
5+ = high
```

## 13. Deterministic question generation

A deterministic approach is possible, but only for certain question types.

### Deterministic can do well

* Which files changed?
* Which exported function/class changed?
* Which import/caller references this symbol?
* Which tests were added or not added?
* Which dependency changed?
* Which config/env/workflow file changed?
* Which API route/schema/migration changed?
* Which risk category was triggered?

### Deterministic is weak for

* Business intent.
* Architectural trade-offs.
* Security reasoning.
* “Why did the author do this?”
* Deep domain consequences.
* Subtle behavioral implications.

So the first product should use:

> **Deterministic evidence extraction + template questions + optional LLM enhancement.**

Do not let the LLM freely invent questions without evidence.

## 14. Question object schema

```ts
type Question = {
  id: string;
  questionSetId: string;

  type:
    | "short_answer"
    | "multiple_choice"
    | "evidence_select"
    | "true_false"
    | "checklist";

  category:
    | "diff"
    | "api"
    | "tests"
    | "security"
    | "data"
    | "dependencies"
    | "config"
    | "architecture"
    | "behavior";

  difficulty: "easy" | "normal" | "hard";

  prompt: string;

  options?: {
    id: string;
    text: string;
  }[];

  expectedAnswer?: string;
  correctOptionIds?: string[];

  rationale: string;

  evidence: EvidenceRef[];

  grading:
    | { mode: "completion"; minChars: number }
    | { mode: "exact_option"; correctOptionIds: string[] }
    | { mode: "keyword"; requiredTerms: string[]; optionalTerms: string[] }
    | { mode: "llm_rubric"; rubric: string; minScore: number };

  blockingEligible: boolean;
};
```

```ts
type EvidenceRef = {
  file: string;
  startLine?: number;
  endLine?: number;
  symbol?: string;
  reason: string;
};
```

Every question must have at least one evidence reference.

## 15. Question categories

### 1. Diff comprehension

Checks whether the user noticed what changed.

Example:

> Which exported function changed in `src/users/service.ts`, and what part of its signature changed?

Good for easy mode.

### 2. Impact tracing

Checks whether the user considered affected callers/modules.

Example:

> `createUser` changed. Which existing file imports or calls it and may need review?

Good for normal mode.

### 3. Test evidence

Checks whether the user knows what proves the change works.

Example:

> Which test file should give confidence that this behavior still works, and what case should it cover?

Good for normal mode.

### 4. Risk awareness

Checks whether the user understands possible failure modes.

Example:

> This PR changes auth-related code. What is one request that could be incorrectly allowed or denied if the change is wrong?

Good for hard mode.

### 5. Dependency/config awareness

Example:

> This PR changes `package.json`. What new runtime or build-time dependency risk should be checked before merge?

### 6. Data/migration awareness

Example:

> This PR adds a database migration. What would happen if deployment succeeds but the app rollback runs against the new schema?

### 7. Architecture consistency

Example:

> Which existing module or pattern does this new code appear to mirror, and what should stay consistent between them?

Use this only when evidence exists.

## 16. Difficulty calibration

### Easy

Factual questions answerable directly from the diff.

Examples:

* Which file changed?
* Which function was added?
* Which dependency changed?
* Which test file was modified?

Use for:

* beginners,
* small PRs,
* advisory mode,
* first-time users.

### Normal

Requires one step of reasoning from diff to repo context.

Examples:

* Which caller might be affected?
* Which test should cover this?
* Which public contract changed?
* What module owns this logic?

Use as default.

### Hard

Requires consequence prediction.

Examples:

* What security assumption changed?
* What rollback risk exists?
* What could break in production?
* What hidden dependency might be affected?

Use only for high-risk PRs or explicit config.

## 17. Question selection algorithm

Generate many candidates, then rank.

```text
score =
  evidence_strength
  + risk_relevance
  + educational_value
  + answerability
  + category_diversity
  - triviality
  - ambiguity
  - duplicate_penalty
```

Selection rules:

1. Never ask more than 5 questions.
2. Default to 3 questions.
3. Always include at least one non-trivial question if possible.
4. For medium/high-risk PRs, include one risk or test question.
5. Avoid asking more than one pure “which file changed?” question.
6. Do not ask “why” unless intent is available from PR title/body/commit message.
7. Do not ask about code outside extracted context.
8. Do not ask security questions unless evidence supports a security-related risk tag.

Default mix:

```text
1 easy factual question
1 normal impact/test question
1 normal/hard risk question, if applicable
```

## 18. Answer evaluation

### Policy modes

```yaml
answer_policy: completion
```

The user only needs to answer. This is best for early OSS adoption.

```yaml
answer_policy: deterministic
```

Multiple-choice and evidence-select questions can be graded automatically.

```yaml
answer_policy: llm
```

Short answers can be evaluated by an LLM against a rubric. This should be opt-in.

### Blocking rules

Default blocking behavior:

```text
Pass if:
- question set ID matches current HEAD
- all required questions have answers
- deterministic questions are correct
- short answers are non-empty and meet minimum length
```

Do **not** make LLM grading block merges by default.

LLM grading can be too brittle and may frustrate users. For v1, it should provide feedback like:

```text
Answer seems incomplete: you mentioned the changed function but not the affected caller.
```

But not necessarily block.

## 19. LLM integration

LLM should be optional.

### LLM can help with

* Rephrasing questions.
* Creating better distractors.
* Summarizing the change.
* Generating deeper consequence prompts.
* Evaluating short answers with a rubric.
* Suggesting better tests.

### LLM must not

* Invent affected files.
* Invent security implications.
* Decide blocking status by default.
* Send private code without explicit opt-in.
* Hide evidence.

Use this architecture:

```text
deterministic evidence
  ↓
candidate question templates
  ↓
optional LLM enhancement
  ↓
evidence validation
  ↓
final questions
```

All LLM-generated questions must pass validation:

```text
- references existing file/symbol
- grounded in extracted evidence
- not duplicate
- answerable from diff/context
- category matches evidence
```

## 20. Output format

### Job summary

Use `GITHUB_STEP_SUMMARY` to publish readable Markdown in the workflow summary. GitHub Actions supports adding Markdown job summaries through `GITHUB_STEP_SUMMARY`. ([GitHub Docs][5])

Example:

```md
# MergeLearn Guard

Status: Needs answers  
Mode: blocking  
Risk: medium  
Question set: mlq_8f31c2

## What changed

- 4 files changed
- Public API change detected in `src/users/service.ts`
- Test file changed: `src/users/service.test.ts`
- Risk tags: `api`, `test-gap`

## Understanding questions

### Q1 — API / easy

Which exported function changed in `src/users/service.ts`, and what part of its signature changed?

Evidence:
- `src/users/service.ts:14-22`

Expected focus:
- Function name
- Added parameter or return-type change

### Q2 — Tests / normal

Which test should prove this change works, and what case should it cover?

Evidence:
- `src/users/service.test.ts`
- changed code path in `src/users/service.ts`

### Q3 — Impact / normal

Which existing caller may need review because of this signature change?

Evidence:
- `src/users/controller.ts`
- `src/admin/create-user.ts`

## How to answer

Add this section to the PR body:

...
```

### JSON report

```json
{
  "version": 1,
  "mode": "blocking",
  "status": "needs_answers",
  "questionSetId": "mlq_8f31c2",
  "risk": {
    "level": "medium",
    "score": 4,
    "tags": ["api", "test-gap"]
  },
  "diff": {
    "base": "origin/main",
    "head": "HEAD",
    "headSha": "abc123",
    "filesChanged": 4,
    "additions": 120,
    "deletions": 34
  },
  "questions": []
}
```

## 21. GitHub annotations

Use annotations sparingly.

Good annotations:

* “Understanding question generated for this changed API.”
* “Blocking mode: answers missing in PR body.”
* “High-risk path changed: migration/auth/config.”

Do not spam line-level annotations like an AI reviewer.

GitHub Actions workflow commands can create error annotations tied to specific files and lines. ([GitHub Docs][5])

## 22. Blocking status behavior

In advisory mode:

```text
Exit 0
```

In blocking mode:

```text
Exit 1 if answers missing or insufficient
Exit 0 if answers accepted
```

Important: the product itself does not configure branch protection. Users make it blocking by adding the job as a required check.

## 23. Question examples

### Easy

```text
Which files in this PR modify runtime code rather than tests or documentation?
```

```text
Which exported function or class was added or changed?
```

```text
Which dependency or config file changed?
```

### Normal

```text
Which existing caller imports the changed symbol, and why should it be reviewed?
```

```text
Which test file should cover this changed behavior?
```

```text
What user-visible behavior is most likely affected by this change?
```

### Hard

```text
This PR changes authorization logic. What is one request that could be incorrectly allowed if the condition is wrong?
```

```text
This PR changes a database migration. What rollback or deployment-order risk should be checked?
```

```text
This PR changes a shared helper. What second-order effect could appear in modules that do not appear in the diff?
```

## 24. Bad questions to avoid

Avoid:

```text
Do you understand this PR?
```

Too vague.

Avoid:

```text
Why did the author make this change?
```

Unless PR title/body/issue gives clear intent.

Avoid:

```text
What does this code do?
```

Too generic.

Avoid:

```text
Explain the entire architecture of this repo.
```

Too much friction.

Avoid:

```text
Which file changed?
```

Acceptable only in easy mode, but not useful as a default.

## 25. Deterministic templates

### Changed export template

Trigger:

```text
Changed exported function/class/interface/type detected.
```

Prompt:

```text
Which exported symbol changed in `{file}`, and what changed about its signature or shape?
```

Evidence:

```text
file + changed hunk + symbol name
```

Difficulty:

```text
easy
```

### Caller impact template

Trigger:

```text
Changed symbol has usages found by grep/import scan.
```

Prompt:

```text
Which existing caller of `{symbol}` should be reviewed because of this change?
```

Difficulty:

```text
normal
```

### Test gap template

Trigger:

```text
Runtime code changed and no test file changed.
```

Prompt:

```text
No test file changed in this PR. What behavior should a test cover before this is safe to merge?
```

Difficulty:

```text
normal
```

### Auth risk template

Trigger:

```text
Path or diff contains auth/permission/security terms.
```

Prompt:

```text
This PR touches authorization-related code. What is one access-control behavior that could break if this change is wrong?
```

Difficulty:

```text
hard
```

### Config risk template

Trigger:

```text
.env, workflow, Dockerfile, package manager, config files changed.
```

Prompt:

```text
Which environment, build, or deployment assumption changed in this PR?
```

Difficulty:

```text
normal
```

## 26. Minimal analyzers for v1

Start with these analyzers:

### File classifier

Detect:

* runtime code,
* test code,
* docs,
* config,
* lockfiles,
* generated files,
* migrations,
* CI workflows.

### Language detector

Based on extension:

```text
.ts, .tsx, .js, .jsx, .py, .go, .rs, .java, .kt, .cs, .rb, .php
```

### Symbol extractor

V1 can use regex for common languages.

For TypeScript/JavaScript:

```text
export function
export class
export const
export type
export interface
function
class
```

For Python:

```text
def
class
```

For Go:

```text
func
type
```

Tree-sitter can come later. Do not block v1 on perfect AST parsing.

### Usage finder

Use simple search first:

```bash
git grep "symbolName"
```

Rank usages outside the changed file higher.

### Test detector

Detect test files:

```text
*.test.ts
*.spec.ts
__tests__/**
tests/**
test/**
*_test.go
test_*.py
*_spec.rb
```

## 27. Privacy and security

Default behavior:

```text
LLM disabled
no code leaves runner
no telemetry
no SaaS account
local-only analysis
```

If LLM is enabled:

1. Require explicit config.
2. Show warning in README.
3. Redact secrets.
4. Send minimal context.
5. Log which files were sent.
6. Allow `llm.context_max_chars`.
7. Allow `llm.exclude_paths`.

Security rules:

* Avoid `pull_request_target` by default.
* Do not execute PR code.
* Do not install project dependencies unless explicitly configured.
* Do not run arbitrary scripts from the target repository.
* Treat PR content as untrusted.
* Pin third-party dependencies in the action.
* Recommend users pin the action to a version tag or full SHA.

GitHub recommends pinning third-party actions to a full-length commit SHA for immutable release security in high-security workflows. ([GitHub Docs][4])

## 28. Evaluation requirement for the coding agent

The coding agent must not only implement the tool. It must prove the generated questions are useful.

### Required evaluation harness

Build:

```text
scripts/eval-public-prs.ts
scripts/eval-local-fixtures.ts
fixtures/
  ts-api-change/
  ts-auth-change/
  ts-test-gap/
  py-function-change/
  config-change/
  dependency-change/
```

### Public PR evaluation

The agent should test on at least:

```text
15–30 PRs
5+ public repos
2+ languages if feasible
mix of small and medium diffs
mix of runtime/test/config changes
```

Suggested types of repos:

* small TypeScript libraries,
* Node/Express apps,
* Python libraries,
* Go libraries,
* repos with tests.

The script should:

1. Clone repo.
2. Fetch PR.
3. Checkout base/head.
4. Run MergeLearn Guard.
5. Save report.
6. Score generated questions.

### Usefulness rubric

Each generated question gets 1–5 points:

| Metric            | Meaning                                                |
| ----------------- | ------------------------------------------------------ |
| Groundedness      | Is it based on real files/symbols/diff evidence?       |
| Answerability     | Can the user answer it from the PR and nearby context? |
| Relevance         | Does it relate to the important change?                |
| Non-triviality    | Does it go beyond “which file changed?”                |
| Educational value | Would answering it improve understanding?              |
| Difficulty fit    | Does it match configured difficulty?                   |

### Required thresholds before release

```text
Groundedness: 100% for fixture tests
Major hallucinations: 0
Average usefulness on public PRs: >= 4.0 / 5
Average answerability: >= 4.0 / 5
Too-trivial questions: <= 20%
Unanswerable questions: <= 10%
Blocking-mode false failures on fixtures: 0
```

The agent must write:

```text
eval-runs/<date>/SUMMARY.md
```

Containing:

```md
# MergeLearn Guard Evaluation

Repos tested:
- ...

PRs tested:
- ...

Question quality:
- Average groundedness:
- Average usefulness:
- Average difficulty fit:

Bad examples found:
- ...

Fixes made:
- ...

Remaining weaknesses:
- ...
```

## 29. Automated tests

### Unit tests

Must cover:

* config loading,
* git diff parsing,
* file classification,
* risk detection,
* question generation,
* question ranking,
* answer-section parsing,
* deterministic answer grading,
* Markdown rendering,
* JSON report rendering.

### Snapshot tests

For fixture diffs:

```text
fixtures/ts-api-change
fixtures/ts-auth-change
fixtures/ts-test-gap
fixtures/config-change
```

Snapshots should check:

* generated risk tags,
* question count,
* question categories,
* question difficulty,
* evidence refs,
* no hallucinated paths.

### Integration tests

Run CLI on fixture repos:

```bash
pnpm test:fixtures
```

Expected:

```text
advisory mode exits 0
blocking without answers exits 1
blocking with valid answers exits 0
blocking with wrong deterministic answer exits 1
```

### GitHub Action test

Use local action test or a test workflow:

```yaml
name: Dogfood MergeLearn Guard

on:
  pull_request:

jobs:
  guard:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: ./
        with:
          mode: advisory
```

The repo should dogfood itself.

## 30. Acceptance criteria for v0.1

The release is acceptable when:

1. A user can add the GitHub Action in under 5 minutes.
2. It works with no LLM key.
3. It generates 2–5 grounded questions.
4. It supports advisory and blocking modes.
5. Blocking mode can parse PR-body answers.
6. Diff changes invalidate old answers via question-set ID.
7. It produces a useful job summary.
8. It produces machine-readable JSON.
9. It has fixture tests.
10. It has a public-PR evaluation report.
11. README clearly explains limitations.
12. No private code leaves the runner by default.

## 31. README structure

```md
# MergeLearn Guard

A lightweight PR understanding guardrail for AI-generated code.

## Why

AI can write code faster than humans can understand it. MergeLearn Guard adds a small understanding checkpoint before merge.

## What it does

- Analyzes PR diffs
- Detects risk categories
- Generates 2–5 understanding questions
- Works in advisory or blocking mode
- Does not require an LLM
- Does not send code anywhere by default

## Quickstart

...

## Blocking mode

...

## Config

...

## Question types

...

## LLM mode

...

## Security

...

## Limitations

...

## Roadmap

...
```

## 32. Limitations to state honestly

The README should say:

1. This does not prove true understanding.
2. This does not replace human code review.
3. Deterministic questions are best for concrete diff facts and impact hints.
4. LLM questions may be wrong unless grounded and reviewed.
5. Blocking mode is intentionally lightweight.
6. The tool is most useful as a forcing function and learning aid, not as a certification system.

## 33. Long-term extension points

Keep extension points, but do not build full features yet.

```ts
interface Analyzer {
  name: string;
  supports(context: DiffContext): boolean;
  analyze(context: DiffContext): Promise<AnalysisSignal[]>;
}

interface QuestionGenerator {
  name: string;
  generate(signals: AnalysisSignal[]): Promise<QuestionCandidate[]>;
}

interface QuestionGrader {
  name: string;
  grade(question: Question, answer: Answer): Promise<GradeResult>;
}

interface Renderer {
  name: string;
  render(report: GuardReport): Promise<string>;
}
```

This allows the future tutor repo to reuse:

* question events,
* concept tags,
* user answers,
* difficulty metadata,
* evidence refs.

But this first repo should not become the tutor.

## 34. Future event format for tutor compatibility

Optional output:

```json
{
  "eventType": "mergelearn.question_answered",
  "version": 1,
  "timestamp": "2026-06-26T00:00:00Z",
  "repo": "owner/repo",
  "pr": 123,
  "user": "github-login",
  "question": {
    "id": "q_123",
    "category": "api",
    "difficulty": "normal",
    "concepts": ["typescript.functions", "repo.users.createUser"]
  },
  "result": {
    "answered": true,
    "correct": null,
    "confidence": null
  }
}
```

Do not upload it anywhere in v1. Just save as an artifact or JSON file.

## 35. Product principles

1. **Small friction, high value.**
   The check should take 1–3 minutes, not 20.

2. **Grounded questions only.**
   Every question must point to evidence.

3. **Learning over punishment.**
   The user should feel guided, not examined.

4. **Deterministic by default.**
   LLMs improve quality but should not be required.

5. **Blocking is optional.**
   OSS users should be able to adopt it without changing merge policy.

6. **Do not clone AI review tools.**
   Focus on human understanding.

7. **Make bad questions visible.**
   Evaluation and examples matter as much as code.

## 36. Coding-agent implementation order

Give the coding agent this order:

```text
1. Create project skeleton.
2. Implement config loading and schema validation.
3. Implement Git diff collector.
4. Implement file/language classifier.
5. Implement risk tag detector.
6. Implement deterministic question templates.
7. Implement question ranking and selection.
8. Implement Markdown + JSON renderers.
9. Implement PR-body answer parser.
10. Implement blocking/advisory exit behavior.
11. Implement GitHub Action wrapper.
12. Add fixture repos.
13. Add unit and integration tests.
14. Add public PR evaluation script.
15. Run evaluation on public repos.
16. Improve questions based on evaluation.
17. Write README and limitations.
18. Dogfood the action on this repo.
```

## 37. Final recommended MVP definition

The first OSS version should be:

> **A GitHub Action and CLI that analyzes a PR diff, generates a small set of grounded understanding questions, and optionally blocks merge until the PR body contains answers.**

The strongest differentiator is not fancy AI. It is:

```text
diff evidence → meaningful question → human explanation → optional merge check
```

That is small enough to ship, useful enough to dogfood, and structurally aligned with the later MergeLearn tutor.

[1]: https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches "About protected branches - GitHub Docs"
[2]: https://docs.github.com/en/copilot/how-tos/use-copilot-agents/request-a-code-review/use-code-review "Using GitHub Copilot code review - GitHub Docs"
[3]: https://docs.github.com/en/actions/reference/events-that-trigger-workflows "Events that trigger workflows - GitHub Docs"
[4]: https://docs.github.com/en/actions/security-for-github-actions/security-guides/security-hardening-for-github-actions "Secure use reference - GitHub Docs"
[5]: https://docs.github.com/en/actions/using-workflows/workflow-commands-for-github-actions "Workflow commands for GitHub Actions - GitHub Docs"
