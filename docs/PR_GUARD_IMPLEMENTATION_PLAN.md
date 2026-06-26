# PR Understanding Guard Implementation Plan

## Read this first
- Goal: add a GitHub Action and CLI guard that generates grounded PR-understanding questions and optionally blocks until PR-body answers exist.
- Architecture: reuse the existing local deterministic analyzer; add a thin guard layer for config, report rendering, answer parsing, and action execution.
- Default product shape: advisory, no LLM, no telemetry, no code leaves the runner.
- Blocking mode is lightweight: question-set match, required answers, and minimum answer length. It does not prove true understanding.
- Human decision deferred: repository/package rename and OSI open-source license choice.

## Dependency graph
1. Existing diff analyzer and self-check questions
   -> 2. Guard config/report model
   -> 3. PR-body answer parser/evaluator
   -> 4. CLI command
   -> 5. GitHub Action wrapper
   -> 6. Docs, fixture eval, smoke tests

## Implementation modules
### Module 1: Guard core
- Add config defaults for advisory/blocking, question count, min answer length, and output paths.
- Convert `ChangeContext.selfCheck` into 2-5 guard questions with stable IDs and evidence.
- Produce JSON report and Markdown summary.
- Tests: config defaults, report shape, stable question set.

### Module 2: Answer parsing and evaluation
- Parse answers between `mergelearn:answers:start/end` markers.
- Require current question-set ID in blocking mode.
- Evaluate completion/min-length conservatively.
- Tests: missing marker, stale set ID, short answers, valid answers.

### Module 3: CLI
- Add `mergelearn guard --base --head --mode --answers --out --summary`.
- Advisory exits 0; blocking exits 1 when answers are missing/invalid.
- Tests: advisory writes report, blocking fails without answers, blocking passes with answers.

### Module 4: GitHub Action
- Add `action.yml` and `src/action.ts`.
- Use pull_request event data for base/head refs and PR body.
- Write Markdown to `GITHUB_STEP_SUMMARY` and JSON to `.mergelearn/guard-report.json`.
- Security: do not use `pull_request_target`, do not execute repo code, do not install target deps.

### Module 5: Evaluation and docs
- Add local fixture eval script for repeatable quality checks.
- Add README usage, workflow YAML, answer template, limitations, and security guidance.
- Run `npm run check`, `npm test`, `npm run smoke:bin`, and local guard eval before commit.
