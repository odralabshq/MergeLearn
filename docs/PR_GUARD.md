# MergeLearn Guard

## Read this first
MergeLearn Guard is the simpler OSS-ready branch of MergeLearn: a PR understanding check for AI-assisted code. It analyzes a pull request diff, generates a small set of grounded questions, and can optionally fail until the PR body contains answers.

It is not an AI reviewer, security scanner, or proof of understanding. Its job is to add a lightweight forcing function before merge: someone must look at the important consequences of the change and write down what they understood.

## GitHub Action quickstart

```yaml
name: MergeLearn Guard

on:
  pull_request:
    types: [opened, synchronize, reopened, edited, ready_for_review]

permissions:
  contents: read
  pull-requests: read

jobs:
  guard:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - uses: odralabshq/MergeLearn@feature/oss-pr-understanding-guard
        with:
          mode: advisory
```

To make it blocking, change `mode` to `blocking` and make the workflow job a required status check in branch protection.

## Local CLI quickstart

```bash
npm run build
node dist/cli.js guard --repo . --base origin/main --head HEAD --out .mergelearn --format markdown
```

Blocking mode with a saved PR body:

```bash
node dist/cli.js guard \
  --repo . \
  --base origin/main \
  --head HEAD \
  --mode blocking \
  --answers pr-body.md \
  --out .mergelearn
```

## PR-body answer format

```md
<!-- mergelearn:answers:start -->
### MergeLearn Answers

Question set: mlq_example

A1: I reviewed the changed runtime file and the behavior that changed.
A2: The relevant test should cover the new edge case or changed caller.
A3: If this is wrong, the main risk is the changed path behaving differently for users.
<!-- mergelearn:answers:end -->
```

The question set ID must match the current diff. This invalidates stale answers when the PR changes.

## Configuration

Create `.mergelearn.yml`:

```yaml
version: 1
mode: advisory # advisory | blocking
questions:
  count: 3
  difficulty: normal # easy | normal | hard
  require_answers: true
  answer_policy: completion
blocking:
  fail_if_no_questions: false
  fail_if_answers_missing: true
  allow_short_answer_blocking: false
  min_answer_chars: 20
output:
  job_summary: true
  markdown_report: true
  json_report: true
```

The current config parser intentionally supports the small v1 subset above. Unknown fields are ignored so teams can keep future-facing config comments without breaking the action.

## Security and privacy

Default behavior:
- no LLM key required,
- no telemetry,
- no source code leaves the runner,
- no target repository code is executed,
- no project dependencies from the target repository are installed.

Use `pull_request`, not `pull_request_target`, for the default workflow. `pull_request_target` is privileged and must be treated as a separate security decision.

## Limitations

- Passing blocking mode means answers were supplied, not that the author truly understands the code.
- Deterministic questions are best for concrete diff facts, changed files, tests, and risk hints.
- It does not replace human code review, static analysis, or security scanning.
- It is intentionally lightweight so teams can adopt it without a hosted service.

## Evaluation

Run local fixture evaluation:

```bash
npm run guard:eval:local
```

Run public PR evaluation when `gh` and network access are available:

```bash
npm run guard:eval:public -- --repos honojs/hono,sindresorhus/p-limit --sample 5 --out eval-runs/public
```
