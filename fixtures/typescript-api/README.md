# TypeScript API fixture

Purpose: exercise the Git diff collector and early risk heuristics on a small API-style change.

Suggested scenario:
1. Commit the `base/` tree.
2. Copy `changed/` over the repo root.
3. Run `mergelearn analyze --format markdown`.

Expected signals:
- `src/auth.ts` is production TypeScript.
- `src/auth.test.ts` is a test file.
- `.env.example` is config.
- `package.json` is dependency metadata.
