# MCP setup

MergeLearn exposes a local stdio MCP server. The server is read-only with respect to Git state: it runs read-only Git commands and does not mutate the repository.

## Build first

```bash
npm install
npm run build
```

## Tools exposed

- `analyze_current_changes`: analyze only the current working tree; it does not accept `baseRef` or `headRef`.
- `analyze_branch_diff`: analyze branch diffs, requires `baseRef`, and defaults `headRef` to `HEAD`.

Both tools return:
- human-readable Markdown in `content` by default,
- structured `ChangeContext` in `structuredContent`, including `repoTips` and `selfCheck`,
- basename-only `repoPath` to avoid exposing absolute filesystem layout,
- no raw diff or source snippets unless explicitly requested. Raw diff and snippets are best-effort redacted.

## Example stdio config

Use the built output for stable client configuration:

```json
{
  "mcpServers": {
    "mergelearn": {
      "command": "node",
      "args": ["/home/adam/mergeLearn/dist/mcp.js"],
      "env": {
        "MERGELEARN_ALLOWED_ROOTS": "/home/adam/mergeLearn"
      }
    }
  }
}
```

For development, use `tsx` directly:

```json
{
  "mcpServers": {
    "mergelearn-dev": {
      "command": "/home/adam/mergeLearn/node_modules/.bin/tsx",
      "args": ["/home/adam/mergeLearn/src/mcp.ts"],
      "env": {
        "MERGELEARN_ALLOWED_ROOTS": "/home/adam/mergeLearn"
      }
    }
  }
}
```

## Security posture

Set `MERGELEARN_ALLOWED_ROOTS` to a path-delimited allowlist of repository roots that the MCP client may analyze. On Linux/macOS, separate multiple roots with `:`. On Windows, separate with `;`.

If the variable is unset, MergeLearn accepts any Git repository the local user can access and the MCP server emits a stderr warning. This is useful for CLI dogfood but too broad for LLM-driven MCP clients.

## Example tool arguments

Working tree:

```json
{
  "repoPath": "/home/adam/mergeLearn",
  "format": "markdown",
  "includeSnippets": false,
  "maxSnippets": 8,
  "maxSnippetLines": 10
}
```

Branch diff:

```json
{
  "repoPath": "/home/adam/mergeLearn",
  "baseRef": "main",
  "headRef": "HEAD",
  "format": "json",
  "includeSnippets": false,
  "maxSnippets": 8,
  "maxSnippetLines": 10
}
```

## Structured self-check usage

MCP clients should treat `selfCheck` as interactive learning data:

1. Show a question prompt and evidence first.
2. Ask the human to answer before revealing `answer.value`.
3. Use `answer.acceptable`, `grading.mode`, and `evidence` for deterministic checking.
4. Reveal answers only after the attempt.

Default self-check questions are source-minimizing. Snippet-derived cloze/MCQ
questions appear only when `includeSnippets` is true, and carry
`privacy.requiresSnippetsOptIn: true`.
