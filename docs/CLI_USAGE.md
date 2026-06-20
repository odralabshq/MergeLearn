# CLI usage

MergeLearn ships two bin commands after build:

- `mergelearn`: analyze Git changes and print/write a packet.
- `mergelearn-mcp`: run the stdio MCP server.

## Local developer smoke

```bash
npm install
npm run build
node dist/cli.js analyze --repo . --format json
node dist/cli.js analyze --repo . --format markdown --snippets --max-snippets 3 --max-snippet-lines 8
```

## Link as a local command

```bash
npm run build
npm link
mergelearn analyze --repo /path/to/repo --format markdown
mergelearn analyze --repo /path/to/repo --base main --format json
mergelearn-mcp
```

Undo the global link when done:

```bash
npm unlink -g mergelearn
```

## Output files

```bash
mergelearn analyze --repo . --output mergelearn-output.md
```

`mergelearn-output.md` is gitignored in this repository.

## Snippet privacy defaults

Source snippets are off by default. Opt in only when local source exposure is acceptable:

```bash
mergelearn analyze --repo . --snippets --max-snippets 3 --max-snippet-lines 8
```

Snippets are redacted best-effort and bounded. Raw diffs are also off by default.
