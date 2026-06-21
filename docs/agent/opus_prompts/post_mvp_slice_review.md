You are Opus/Kiro reviewing the MergeLearn MVP slice in /home/adam/mergeLearn.

Please inspect the current repository and critique the product/code before scope expands.

Review scope:
- Git-first CLI analyzer and MCP stdio server.
- Zod ChangeContext contract with changed files, totals, raw diff redaction, and riskHotspots.
- Risk engine categories: dependency-change, config-change, deleted-test, prod-code-without-test.
- Markdown packet renderer, fixture eval, and tests.

Key commands already passing:
- npm run check
- npm test (13 tests)
- npm run build

Please return:
1. Top 5 correctness/security/product risks, ranked.
2. Specific code/test changes recommended before adding LLM enhancement.
3. Any overbuilt or underbuilt parts.
4. Whether MCP tool shape is appropriate for an advisory local-first product.
5. Which recommendation should be acted on first.

Do not modify files. Return concise but concrete critique with file paths where relevant.
