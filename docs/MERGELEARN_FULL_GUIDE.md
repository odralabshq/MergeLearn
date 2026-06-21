# MergeLearn full guide

## Read this first

MergeLearn is a local Git and MCP assistant for understanding AI-assisted code changes.
It turns a Git diff into a compact, evidence-grounded packet that helps you review,
learn from, and sanity-check changes before you trust them.

Use MergeLearn when you want more than `git diff`:

- `git diff` shows raw line changes.
- MergeLearn explains the change shape, risk hotspots, review order, nearby repo context,
  repo tips, and learning self-check questions.
- With MCP, an AI agent can use the structured output to quiz you interactively.

Current status: private dogfood MVP. It works locally through CLI and MCP, but it is
not a hosted service, not a hard merge gate, and not a full semantic code tutor yet.

The most important rule: MergeLearn is local-first. It does not send source code to
external services by default. Raw diffs and source snippets are opt-in.

## What MergeLearn can do today

MergeLearn can analyze:

- uncommitted working-tree changes,
- branch diffs such as `origin/main` to `HEAD`,
- single commits by resolving parent/head SHAs,
- changed files including added, modified, deleted, renamed, copied, binary,
  CRLF, detached-HEAD, no-HEAD, clean-tree, untracked, and submodule pointer cases.

It can output:

- Markdown packets for humans,
- JSON `ChangeContext` objects for scripts and tools,
- MCP `structuredContent` for AI agents,
- optional bounded source snippets,
- optional redacted raw diffs in JSON.

It currently provides:

- changed-file summaries,
- additions/deletions totals,
- language and file-category detection,
- evidence-grounded risk hotspots,
- severity and confidence labels,
- review focus ordering,
- low-confidence blast-radius hints,
- nearby tests and sibling-file context,
- repo tips,
- educational self-check questions,
- separate answer keys,
- snippet-derived fill-in-the-blank or multiple-choice questions when snippets are enabled.

## What MergeLearn is not

MergeLearn is intentionally not:

- a required PR gate,
- a hosted SaaS service,
- a generic AI code review clone,
- a proof that code is correct,
- an auto-fixer,
- a secret scanner replacement,
- a full semantic code index,
- a full coding tutor with long-term progress tracking.

Think of it as a local, deterministic change-understanding layer. It helps you
know where to look and what to ask before you trust a change.

## Repository and package facts

- Local repo path in this environment: `/home/adam/mergeLearn`
- Product name: MergeLearn
- npm package name: `mergelearn`
- CLI command after linking: `mergelearn`
- MCP command after linking: `mergelearn-mcp`
- Runtime: Node.js >= 20
- Package manager: npm
- Language: TypeScript
- Tests: Vitest
- License: PolyForm Noncommercial License 1.0.0
- Copyright holder: Odra Labs
- Package status: private package, not public npm release yet

## Setup from a fresh checkout

```bash
cd /home/adam/mergeLearn
npm install
npm run build
```

Verify the local install:

```bash
npm run check
npm test
npm run smoke:bin
npm pack --dry-run
```

Expected result today: all commands pass and `npm test` runs 63 tests.

## CLI usage

Run from built output:

```bash
cd /home/adam/mergeLearn
node dist/cli.js analyze --repo . --format markdown
node dist/cli.js analyze --repo . --format json
```

Analyze your uncommitted working tree:

```bash
node dist/cli.js analyze \
  --repo . \
  --format markdown \
  --output mergelearn-working-tree.md
```

Analyze commits on your branch that are not on `origin/main`:

```bash
node dist/cli.js analyze \
  --repo . \
  --base origin/main \
  --head HEAD \
  --format markdown \
  --output mergelearn-branch.md
```

Analyze only the latest commit. Use resolved SHAs because ref expressions like
`HEAD~1` are intentionally rejected by the safe-ref validator:

```bash
BASE=$(git rev-parse HEAD~1)
HEAD_SHA=$(git rev-parse HEAD)

node dist/cli.js analyze \
  --repo . \
  --base "$BASE" \
  --head "$HEAD_SHA" \
  --format markdown \
  --output mergelearn-latest-commit.md
```

Enable bounded snippets only when source exposure is acceptable:

```bash
node dist/cli.js analyze \
  --repo . \
  --base origin/main \
  --head HEAD \
  --format markdown \
  --snippets \
  --max-snippets 3 \
  --max-snippet-lines 8
```

## Install/link as local commands

For easier local dogfood:

```bash
cd /home/adam/mergeLearn
npm run build
npm link
```

Then run from any repository:

```bash
mergelearn analyze --repo /path/to/repo --format markdown
mergelearn analyze --repo /path/to/repo --base origin/main --head HEAD --format json
mergelearn-mcp
```

Undo the global link when finished:

```bash
npm unlink -g mergelearn
```

## CLI option reference

```text
mergelearn analyze [options]

-r, --repo <path>            repository path
-b, --base <ref>             base ref for branch diff
--head <ref>                 head ref for branch diff, defaults to HEAD
-f, --format <format>        json or markdown, defaults to markdown
-o, --output <path>          write output to file instead of stdout
--raw-diff                   include raw diff in JSON output
--snippets                   include bounded redacted source snippets
--max-snippets <count>       max snippets when snippets are enabled, max 20
--max-snippet-lines <count>  max lines per snippet, max 40
```

## What the Markdown packet contains

The Markdown packet is the human-facing report. It usually includes:

1. Executive summary: mode, refs, total files, additions, deletions.
2. Changed files: file paths, statuses, languages, additions, deletions.
3. Risk hotspots: evidence, severity, confidence, and suggested checks.
4. Blast-radius hints: low-confidence related paths to inspect.
5. Repo context: nearby tests and sibling files.
6. Review focus path: what to inspect first.
7. Repo tips: evidence-backed hints about tests, package manager, config, dependencies.
8. Learning self-check: questions to answer before trusting the change.
9. Self-check answer key: answers separated from prompts.
10. Source snippets: only when snippets are enabled; sometimes hidden to avoid spoiling cloze answers.
11. Suggested next actions.

Use the packet as a review map. Read the summary, inspect the risk hotspots,
follow the review focus path, answer the self-check questions, then inspect raw
diff/code where needed.

## What the JSON output contains

JSON output is the machine-readable `ChangeContext`. Important top-level fields:

- `repoPath`: repository basename only, not the full absolute path,
- `mode`: `working-tree` or `branch-diff`,
- `baseRef` and `headRef`: present for branch diffs,
- `currentBranch`,
- `files`,
- `riskHotspots`,
- `blastRadiusHints`,
- `repoContext`,
- `sourceSnippets`,
- `selfCheck`,
- `repoTips`,
- `totals`,
- optional `rawDiff`.

Use JSON when another script, CI job, MCP client, or AI agent should consume the result.

## Quick JSON summary example

```bash
node dist/cli.js analyze \
  --repo . \
  --base origin/main \
  --head HEAD \
  --format json \
  --snippets \
  --max-snippets 3 \
  --max-snippet-lines 8 \
  > mergelearn-output.json

python3 - <<'PY'
import json
with open('mergelearn-output.json') as f:
    d = json.load(f)
print({
    'mode': d['mode'],
    'files': d['totals']['files'],
    'additions': d['totals']['additions'],
    'deletions': d['totals']['deletions'],
    'riskHotspots': len(d['riskHotspots']),
    'repoTips': len(d['repoTips']),
    'selfCheck': len(d['selfCheck']),
})
print('first files:', [f['path'] for f in d['files'][:8]])
PY
```

## Using it as a learning tool

MergeLearn is useful when AI helped write code and you want to keep learning instead
of blindly accepting the diff.

A good workflow:

1. Run MergeLearn with snippets enabled on the branch or working tree.
2. Read the executive summary and review focus path.
3. Answer the self-check questions without looking at the answer key.
4. Inspect the evidence paths for any question you got wrong.
5. Only then read the raw diff/code for the risky files.
6. Ask your AI agent to explain concepts you missed, grounded in the packet.

## MCP setup

Build first:

```bash
cd /home/adam/mergeLearn
npm install
npm run build
```

Stable MCP server command:

```bash
node /home/adam/mergeLearn/dist/mcp.js
```

Example MCP client config:

```json
{
  "mcpServers": {
    "mergelearn": {
      "command": "node",
      "args": ["/home/adam/mergeLearn/dist/mcp.js"],
      "env": {
        "MERGELEARN_ALLOWED_ROOTS": "/home/adam/mergeLearn:/path/to/other/repos"
      }
    }
  }
}
```

`MERGELEARN_ALLOWED_ROOTS` is important for LLM-driven MCP clients. It limits which
local repositories the agent can ask MergeLearn to inspect. Use `:` between paths
on Linux/macOS and `;` on Windows.

MCP tools:

- `analyze_current_changes`: working-tree-only analysis.
- `analyze_branch_diff`: branch or commit-range analysis with required `baseRef`.

Both tools can return Markdown text and structured `ChangeContext` data.

## Example MCP prompts for an AI agent

Analyze current changes:

```text
Use the mergelearn MCP tool to analyze current changes in /home/adam/mergeLearn.
Return the Markdown packet and then ask me the self-check questions one at a time.
Do not reveal answers until I answer.
```

Analyze branch commits:

```text
Use mergelearn analyze_branch_diff on /home/adam/mergeLearn from origin/main to HEAD.
Enable snippets with maxSnippets 3 and maxSnippetLines 8.
Summarize the risk hotspots, then quiz me on the selfCheck questions.
```

Use as a tutor while coding with AI:

```text
Use mergelearn on this branch. Act as my coding tutor:
1. Explain the change in plain English.
2. Ask one self-check question at a time.
3. If I answer incorrectly, explain the concept and point to the evidence path.
4. Finish with what I should understand before continuing development.
```

## CI advisory usage

MergeLearn is designed for non-blocking CI. The CI job should generate a packet and
upload it as an artifact or post it as a comment. It should not block a merge just
because risk hotspots exist.

Generic command after building MergeLearn:

```bash
node /path/to/mergelearn/dist/cli.js analyze \
  --repo "$TARGET_REPO" \
  --base "$BASE_REF" \
  --head "$HEAD_REF" \
  --format markdown \
  --output mergelearn-output.md
```

For GitHub Actions, use `fetch-depth: 0` on the target checkout so branch diffs have
enough history. If snippets are acceptable in CI, add `--snippets --max-snippets 3
--max-snippet-lines 8`.

## How MergeLearn works internally

High-level flow:

```text
CLI or MCP request
  -> collectChangeContext(options)
  -> read-only Git commands
  -> file status and diff parsing
  -> file classification
  -> risk hotspot analysis
  -> blast-radius hints
  -> repo context summaries
  -> optional raw diff and snippets
  -> repo tips
  -> self-check questions
  -> Zod schema validation
  -> Markdown, JSON, or MCP response
```

Main source areas:

- `src/cli.ts`: CLI flags and output writing.
- `src/mcp.ts`: stdio MCP server and tool schemas.
- `src/core/diffCollector.ts`: shared orchestration.
- `src/core/schema.ts`: public `ChangeContext` contract.
- `src/core/renderMarkdown.ts`: Markdown packet renderer.
- `src/core/risk.ts`: risk hotspot heuristics.
- `src/core/blastRadius.ts`: related-file hints.
- `src/core/repoContext.ts`: nearby tests and sibling files.
- `src/core/repoTips.ts`: evidence-backed repo tips.
- `src/core/selfCheck.ts`: learning questions and answer keys.
- `src/core/snippets.ts`: bounded source snippet extraction.
- `src/core/redact.ts`: best-effort redaction.
- `tests/`: Vitest coverage for CLI, MCP, Git edge cases, output, and privacy.

The architecture is deliberately simple: CLI and MCP do not implement separate
analysis logic. Both call the same deterministic core, so Markdown, JSON, and MCP
stay aligned.

## Privacy and safety model

Defaults are conservative:

- no external LLM calls,
- no network calls from the analyzer,
- read-only Git commands,
- no raw diff unless requested,
- no source snippets unless requested,
- repository path in structured output is basename-only,
- snippets and raw diffs are best-effort redacted,
- snippet-derived quiz answers avoid redacted/secret-like/path/user tokens,
- MCP can be confined with `MERGELEARN_ALLOWED_ROOTS`.

Snippet rules:

- `--snippets` or `includeSnippets: true` is required.
- `maxSnippets` is capped at 20.
- `maxSnippetLines` is capped at 40.
- Snippet-derived cloze/MCQ questions are generated only for recognized code files.
- Markdown may hide snippet bodies when they would reveal quiz answers.

## Current limitations

MergeLearn does not yet provide:

- a full AST or call graph,
- full semantic correctness judgments,
- automatic test execution in the packet,
- GitHub PR comment posting by default,
- hosted UI/SaaS,
- long-term personalized learning progress,
- spaced repetition,
- LLM-generated explanations by default,
- automatic merge blocking.

These are deliberate boundaries for the MVP. The strongest next product layer is an
interactive learning mode on top of the existing `selfCheck` and `repoTips` data.

## Common troubleshooting

If `mergelearn` is not found:

```bash
cd /home/adam/mergeLearn
npm run build
npm link
```

If branch analysis fails with an unsafe ref such as `HEAD~1`, resolve it first:

```bash
git rev-parse HEAD~1
git rev-parse HEAD
```

If MCP cannot access a repo, update `MERGELEARN_ALLOWED_ROOTS` to include that
repo path and restart or reload your MCP client.

If output has zero changed files, check whether the repo is clean:

```bash
git status -sb
```

If snippets do not produce code puzzles, that can be expected. Cloze/MCQ generation
only runs for eligible code snippets and skips prose, docs, generated files, unsafe
tokens, and redacted values.

## Public-release and license status

The project is licensed under PolyForm Noncommercial License 1.0.0 with Odra Labs
as copyright holder. Public noncommercial use is allowed under that license.
Commercial use requires separate permission from Odra Labs.

The package is still marked private in `package.json`, so it is not ready for npm
publishing until that is intentionally changed. Making the GitHub repository public
is separate from publishing the npm package.

## Where to read next

- `README.md`: shorter setup and usage overview.
- `docs/CLI_USAGE.md`: focused CLI notes.
- `docs/MCP_SETUP.md`: focused MCP setup and tool argument notes.
- `docs/EVAL_AUTHORING.md`: fixture/eval authoring guidance.
- `docs/RELEASE_CHECKLIST.md`: private dogfood release checklist.
- `docs/AGENT_REPO_BRIEFING.md`: agent-facing technical briefing.
- `docs/agent/`: project state, decisions, architecture, reviews, and handoff docs.
