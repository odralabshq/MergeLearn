# MergeLearn

MergeLearn is a local Git/MCP assistant that turns AI-assisted code changes into compact, evidence-grounded understanding packets.

It is advisory and educational. It is not a merge blocker and does not send source code to external services by default.

Current status: private dogfood MVP.

## License

MergeLearn is licensed under the PolyForm Noncommercial License 1.0.0.

Noncommercial use is allowed under the public license. Commercial use requires separate permission from the copyright holder, Odra Labs. Odra Labs may also grant separate commercial, internal, or company-specific licenses outside the public license.

This is a source-available license, not an OSI-approved open-source license.

## What it can do

- Analyze current working-tree changes or a branch diff.
- Emit Markdown or JSON change understanding packets.
- Highlight risk hotspots with severity and confidence labels.
- Suggest review focus and low-confidence blast-radius hints.
- Include nearby repo context, evidence-backed repo tips, and structured educational self-check questions with a separate answer key.
- Optionally include bounded, best-effort-redacted source snippets and snippet-derived fill-in-the-blank questions.
- Expose the same analyzer through a stdio MCP server.

## MergeLearn Guard: PR understanding check

This branch also includes MergeLearn Guard, a lightweight GitHub Action and CLI mode for PR understanding checks. It generates grounded questions from a PR diff and can optionally fail until the PR body contains answers.

Quick local run:

```bash
npm run build
node dist/cli.js guard --repo . --base origin/main --head HEAD --out .mergelearn --format markdown
```

GitHub Action usage and blocking-mode answer format are documented in `docs/PR_GUARD.md`.

## Requirements

- Node.js >= 20
- npm
- git

## Local setup

```bash
cd /home/adam/mergeLearn
npm install
npm run build
```

Run the full local verification suite:

```bash
npm run check
npm test
npm run smoke:bin
npm pack --dry-run
```

Current expected result: all commands pass. `npm test` currently covers CLI, MCP, Git edge cases, privacy guards, renderer output, fixture evals, and package/version behavior.

## Use as a CLI from this repo

```bash
# Analyze this repo's working tree as JSON.
node dist/cli.js analyze --repo . --format json

# Analyze this repo's working tree as Markdown.
node dist/cli.js analyze --repo . --format markdown

# Analyze a branch diff.
node dist/cli.js analyze --repo . --base main --head HEAD --format markdown
```

Write a packet to a file:

```bash
node dist/cli.js analyze --repo . --output mergelearn-output.md
```

Opt in to bounded source snippets only when local source exposure is acceptable. In Markdown, snippet bodies may be hidden when snippet-derived self-check questions are generated so the answer is not shown above the puzzle:

```bash
node dist/cli.js analyze --repo . --format markdown --snippets --max-snippets 3 --max-snippet-lines 8
```

`mergelearn-output.md` is gitignored in this repo.

## Install/link as local commands

For local dogfood, link the package globally:

```bash
npm run build
npm link
```

Then run it from any local repo:

```bash
mergelearn analyze --repo /path/to/repo --format markdown
mergelearn analyze --repo /path/to/repo --base main --head HEAD --format json
```

Undo the global link when finished:

```bash
npm unlink -g mergelearn
```

## Use as an MCP server

Build first:

```bash
npm install
npm run build
```

Configure your MCP client to launch the built stdio server:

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

`MERGELEARN_ALLOWED_ROOTS` is a path-delimited allowlist. Use `:` on Linux/macOS and `;` on Windows.

The MCP server exposes two tools:

- `analyze_current_changes`: analyze working-tree changes only.
- `analyze_branch_diff`: analyze `baseRef...headRef` branch diffs.

Example working-tree tool arguments:

```json
{
  "repoPath": "/path/to/repo",
  "format": "markdown",
  "includeSnippets": false
}
```

Example branch-diff tool arguments:

```json
{
  "repoPath": "/path/to/repo",
  "baseRef": "origin/main",
  "headRef": "HEAD",
  "format": "json",
  "includeSnippets": false
}
```

Privacy defaults:

- Raw diff output is off unless `includeRawDiff` is true.
- Source snippets are off unless `includeSnippets` is true.
- Structured `selfCheck` and `repoTips` are included in JSON/MCP output; default questions are source-minimizing.
- Snippet-derived cloze/MCQ questions are generated only when snippets are enabled.
- Snippets are bounded and best-effort redacted.
- The analyzer runs read-only Git commands.
- If `MERGELEARN_ALLOWED_ROOTS` is unset, the MCP server warns because LLM clients could request any repo readable by the local user.

More MCP details live in `docs/MCP_SETUP.md`.

## Use as a CI/CD advisory check

MergeLearn should be advisory in CI: it can fail if the tool itself errors, but it should not fail a PR because it found risk. Upload the packet as an artifact or post it as a non-blocking PR comment.

### GitHub Actions example

Create `.github/workflows/mergelearn.yml` in the repo you want to analyze:

```yaml
name: MergeLearn advisory packet

on:
  pull_request:

jobs:
  mergelearn:
    runs-on: ubuntu-latest
    permissions:
      contents: read
    steps:
      - name: Checkout target repo
        uses: actions/checkout@v4
        with:
          fetch-depth: 0

      - name: Checkout MergeLearn
        uses: actions/checkout@v4
        with:
          repository: YOUR_ORG_OR_USER/mergeLearn
          path: .mergelearn
          fetch-depth: 1
          # If mergeLearn is private and outside this repo/org, add:
          # token: ${{ secrets.MERGELEARN_REPO_TOKEN }}

      - name: Setup Node
        uses: actions/setup-node@v4
        with:
          node-version: 20

      - name: Install and build MergeLearn
        working-directory: .mergelearn
        run: |
          npm ci
          npm run build

      - name: Generate advisory packet
        run: |
          git fetch origin "${{ github.base_ref }}" --depth=1
          node .mergelearn/dist/cli.js analyze \
            --repo "$GITHUB_WORKSPACE" \
            --base "origin/${{ github.base_ref }}" \
            --head HEAD \
            --format markdown \
            --output mergelearn-output.md

      - name: Upload advisory packet
        uses: actions/upload-artifact@v4
        with:
          name: mergelearn-output
          path: mergelearn-output.md
```

CI notes:

- Use `fetch-depth: 0` for the target repo so branch diffs have enough Git history.
- Replace `YOUR_ORG_OR_USER/mergeLearn` with the actual repository that contains this project.
- For private cross-repo checkout, create a read-only token secret and use it only for the MergeLearn checkout step.
- This workflow uploads the packet as an artifact. It does not block merges because of risk findings.
- If you want a required technical check, make only tool failures fail the job.
- To analyze snippets in CI, add `--snippets --max-snippets 3 --max-snippet-lines 8`, but only if CI source exposure is acceptable.

A generic CI command after building MergeLearn is:

```bash
node /path/to/mergelearn/dist/cli.js analyze \
  --repo "$TARGET_REPO" \
  --base "$BASE_REF" \
  --head "$HEAD_REF" \
  --format markdown \
  --output mergelearn-output.md
```

## Project docs

- Full functionality, setup, usage, and architecture guide: `docs/MERGELEARN_FULL_GUIDE.md`
- Standalone repo/product briefing for future agents: `docs/AGENT_REPO_BRIEFING.md`
- MCP setup: `docs/MCP_SETUP.md`
- CLI usage: `docs/CLI_USAGE.md`
- Fixture/eval authoring: `docs/EVAL_AUTHORING.md`
- Private dogfood release checklist: `docs/RELEASE_CHECKLIST.md`
- Agent state and handoff files: `docs/agent/`
