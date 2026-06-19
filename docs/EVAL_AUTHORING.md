# Fixture and eval authoring

MergeLearn evals are lightweight regression tests that check whether a packet stays useful, compact, and grounded.

## When to add a fixture/eval

Add one when a product claim or risk heuristic could regress silently:

- a new risk category,
- a new changed-file shape,
- a report-format promise,
- an expected false-positive suppression,
- a privacy/security behavior.

## Fixture styles

### Directory fixture

Use `fixtures/<name>/base` and `fixtures/<name>/changed` when the scenario is reusable or easy to inspect manually.

Pattern:
1. Copy `base/` into a temp Git repo.
2. Commit it.
3. Copy `changed/` over the repo.
4. Run `collectChangeContext()` and `renderMarkdownPacket()`.
5. Assert facts and absence of invented files.

### Inline fixture

Use inline temp-repo setup in `tests/eval/*.test.ts` when the scenario is small.

Pattern:
1. Create a temp repo.
2. Write minimal files.
3. Commit baseline.
4. Apply the change.
5. Assert structured fields and rendered packet text.

## Useful eval assertions

Prefer assertions on stable facts, not exact prose, unless the prose is the contract.

Good checks:
- required files are present in `context.files`,
- expected risk categories appear with the right evidence path,
- expected nearby tests or sibling files appear in `repoContext`,
- packet includes a self-check section,
- packet remains under a compact length threshold,
- packet does not include invented file names.

Avoid brittle checks:
- exact ordering when order is not meaningful,
- exact full Markdown unless using `tests/golden/`,
- implementation-specific hunk counts for generated or binary files.

## Scored evals

For product usefulness, prefer a small score report:

```ts
const checks = [
  { name: 'expected source file', passed: paths.includes('src/auth.ts') },
  { name: 'self-check present', passed: packet.includes('Learning self-check') },
];
const passed = checks.filter((check) => check.passed).length;
const report = {
  total: checks.length,
  passed,
  score: passed / checks.length,
  failed: checks.filter((check) => !check.passed).map((check) => check.name),
};
expect(report.score).toBeGreaterThanOrEqual(0.8);
```

This keeps failures explainable without overfitting every word.

## Privacy checks

When adding LLM-facing or raw-diff features, include a fixture containing realistic dummy secrets and assert that raw values are absent. Never use real credentials.
