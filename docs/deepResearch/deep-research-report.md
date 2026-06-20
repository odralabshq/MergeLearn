# MergeLearn structured self-check design report

## Executive summary

MergeLearn is already well-positioned to add a structured self-check feature because its current architecture is deterministic, local-first, and contract-driven: CLI and MCP are thin entry points over a shared TypeScript core that already emits `ChangeContext` as JSON and renders a compact Markdown packet. The limiting factor is not collection or rendering, but that the current “Learning self-check” is explicitly a placeholder: according to the handoff report, it is hardcoded in Markdown, not derived from repo evidence, and not present in `ChangeContext`, JSON output, or MCP structured responses. fileciteturn0file0 fileciteturn0file1

The best MVP is therefore **not** an LLM-heavy tutoring layer. It is a **deterministic, schema-backed `selfCheck` array** added to `ChangeContext`, generated from existing evidence already available in the repo: changed files, risk hotspots, blast-radius hints, repo context, optional snippets, and privacy settings. This keeps the feature honest, testable, local by default, and aligned with the product thesis that MergeLearn helps developers understand AI-assisted changes before trusting them. fileciteturn0file0 fileciteturn0file1

The strongest design is a two-tier model. By default, MergeLearn should generate **concept**, **repo-tip**, and **multiple-choice** questions that do not expose source code. When the user has explicitly enabled snippets, it may additionally generate **cloze** questions from already-redacted, bounded snippets. This ordering is important because retrieval-practice research consistently finds that actively recalling information improves retention more than repeated rereading, and programming-education research shows that “Explain in Plain English” style code-comprehension tasks are strongly associated with programming proficiency. Hiding answers by default is therefore not a cosmetic choice; it is a learning mechanism. citeturn9search0turn9search2turn23search0turn9academia59turn23search3

From an ecosystem perspective, MergeLearn should stay conservative. For the MVP, continue using Git as the authoritative source of change evidence, the existing diff parser path, and Zod for the runtime contract. Introduce a dedicated `selfCheck.ts` generator module. Use deterministic tokenisation and line-level heuristics for cloze generation rather than AST-heavy generation. For future semantic enrichment, the most credible TypeScript/Node options are `ts-morph` for TypeScript-only structural analysis, `tree-sitter` for multi-language incremental parsing, and `@typescript-eslint/typescript-estree` or `@babel/parser` where ESTree compatibility is more important than full repository semantics. citeturn22search0turn11view0turn4view0turn17search1turn1search0turn10search1turn16search0

The privacy and legal posture should remain strict. Default self-checks should not contain raw source. When snippets are enabled, MergeLearn should redact before blanking, forbid secret-like tokens from being selected as answers, and clearly mark snippet-derived questions as opt-in. That approach matches the repo’s current privacy model, aligns with data-minimisation and purpose-limitation principles in UK GDPR/EU GDPR guidance, and follows industry best practice that secret exposure should be prevented before broader propagation into logs, comments, or external services. fileciteturn0file0 citeturn8search0turn8search1turn8search4turn7search0turn7search1turn3view0turn2search1turn2search2

The recommended delivery plan is a **two-to-four week MVP** that adds the schema, deterministic question generator, Markdown/JSON/MCP propagation, privacy-gated cloze generation, and test coverage. A later **three-to-six month roadmap** can add AST-aware distractor generation, richer MCP prompt flows, rubric-based answer checking, repo-specific learning analytics, and an optional LLM explanation layer over already-grounded evidence. fileciteturn0file1 citeturn12view3turn5search1turn17academia39

## Assumptions and current-state inventory

### Assumptions

This report assumes the repo structure described in the uploaded briefing is current: a TypeScript core on Node.js, `src/cli.ts` and `src/mcp.ts` thin entry points, `collectChangeContext(options)` in the shared core, `ChangeContext` defined in `src/core/schema.ts`, and JSON/Markdown outputs as the public contract. I have **not** directly inspected every source file in the repository in this turn; where exact implementation detail is not visible, the report treats the uploaded repository briefing and handoff report as the source of truth and flags inferred details as assumptions. fileciteturn0file0 fileciteturn0file1

### Current code paths that likely produce `ChangeContext`

The briefing gives a sufficiently detailed inventory to reconstruct the current change-understanding pipeline. The shared core appears to be centred on `collectChangeContext(options)` in `src/core/diffCollector.ts`, with supporting modules for Git execution, ref validation, repo path validation, status parsing, classification, risk analysis, blast-radius hints, repo context, snippet extraction, redaction, Markdown rendering, schema validation, and public exports. CLI and MCP are intentionally thin wrappers over that shared path. fileciteturn0file0

| Area | Likely file | Current role | Relevance to `selfCheck` |
|---|---|---|---|
| CLI entry | `src/cli.ts` | Parses flags, selects output format, writes output | Needs flags for self-check visibility, counts, and interactive mode |
| MCP entry | `src/mcp.ts` | Exposes `analyze_current_changes` and `analyze_branch_diff` | Must return structured `selfCheck` in tool responses; may later expose prompts |
| Core orchestration | `src/core/diffCollector.ts` | Collects deterministic Git and filesystem evidence into `ChangeContext` | Best place to invoke `generateSelfCheck()` |
| Schema | `src/core/schema.ts` | Defines Zod contract for `ChangeContext` | Must gain `selfCheck` schema and opt-in metadata |
| Types | `src/core/types.ts` | TS types inferred from schemas | Must export `SelfCheckQuestion`, `EvidencePointer`, etc. |
| Markdown | `src/core/renderMarkdown.ts` | Renders compact change packet | Must stop hardcoding Q/A and render structured prompts with hidden answers |
| Snippets | `src/core/snippets.ts` | Produces bounded optional source snippets | Feeds privacy-gated cloze generation |
| Redaction | `src/core/redact.ts` | Best-effort secret masking | Must run before any blanking or answer extraction |
| Repo context | `src/core/repoContext.ts` | Nearby tests and sibling-file summaries | Source for concept and repo-tip questions |
| Risk engine | `src/core/risk.ts` | Advisory hotspot heuristics | Source for review-order, risk, and impact questions |
| Blast radius | `src/core/blastRadius.ts` | Low-confidence import/reference hints | Source for impact and review-scope questions |

The key point is that MergeLearn already computes the raw materials needed for useful educational prompts. The missing step is to convert those materials into a structured pedagogical object, not to build a new analysis subsystem from scratch. fileciteturn0file0

### Current outputs and the honesty gap

Today’s public outputs are `ChangeContext` JSON and deterministic Markdown. The briefing says `ChangeContext` includes repo name, mode, refs, changed files, risk hotspots, blast-radius hints, repo context, opt-in source snippets, totals, and optional raw diff. The handoff report adds the critical negative fact: the current “Learning self-check” section is three hardcoded Q/A strings rendered inline, with no schema field behind it. That means it is not queryable, not testable as data, and not reusable by MCP clients. fileciteturn0file0 fileciteturn0file1

That gap matters strategically. MergeLearn’s stated differentiator is “grounded change understanding and developer learning”, but the existing implementation only fully delivers the first half. Fixing that is precisely what a structured `selfCheck` contract does. fileciteturn0file0 fileciteturn0file1

## External survey and design signals

### Existing PR-comprehension and AI review tools

The adjacent market is crowded with tools that review pull requests, but most are trying to be bug-finders, reviewers, or codebase-aware assistants rather than local educational packet generators. GitHub Copilot code review focuses on review feedback directly in pull requests. CodeRabbit positions itself as automated, context-aware code review across PRs, IDEs, and CLI. Greptile emphasises full-codebase understanding and graph-based review. Graphite focuses on stacked PR workflows and review ergonomics, including diffing between reviewed PR versions. Sourcegraph Cody positions itself as a codebase-aware assistant that uses repository context for understanding and fixing code. citeturn6search2turn6search0turn6search3turn18search4turn18search1turn18search0turn6search1

That competitive survey suggests two important things for MergeLearn. First, “AI reviewer” is already a red-ocean label. Second, MergeLearn’s educational emphasis is not cosmetic; it is a differentiator that should be made concrete in the contract and UX. The benchmark evidence supports this positioning: in SWE-PRBench, eight frontier models found only 15–31% of human-flagged review issues in a diff-only setting, and more context did not reliably improve performance; a structured 2,000-token diff-with-summary prompt outperformed bulkier full-context prompts. In practice, that argues for **compact, evidence-grounded self-checks** rather than a maximal-context review monologue. citeturn18academia24turn6academia52

### Diff, AST, and parsing libraries

For change understanding and question generation, the library choice should reflect the MVP’s scope. The repo briefing already states that MergeLearn uses `parse-git-diff`, which parses Git diffs into a structured AST-like format. `parse-diff` is a simpler unified diff parser, while `jsdiff` is a text differencing library based on Myers-style differencing and is better suited to token- or line-level comparisons than Git-aware diff metadata. For MergeLearn, `parse-git-diff` remains the best fit because it preserves Git diff semantics that the packet already relies on. fileciteturn0file0 citeturn22search0turn22search1turn4view2

For AST and structural enrichment, the TypeScript/Node ecosystem breaks into three sensible paths. `ts-morph` wraps the TypeScript compiler API and is excellent when the repository or changed files are mostly TypeScript or JavaScript. `@typescript-eslint/typescript-estree` converts TypeScript into ESTree-compatible ASTs and is strong when downstream tooling expects ESTree. `@babel/parser` handles JavaScript, JSX, and TypeScript syntax broadly, but it is syntactic rather than semantically project-aware. `tree-sitter` gives robust, incremental parsing across many languages and has Node bindings and WebAssembly bindings, making it the best long-term option if MergeLearn evolves from lightweight Git-first heuristics to multi-language structural questions. Semgrep is valuable as a rule engine and inter-file analysis platform, but it is heavier than needed for the first self-check MVP. citeturn4view0turn10search1turn16search0turn16search2turn17search1turn1search0turn16search1

Recent research supports a staged path. Tree-sitter-based codebase memory systems can deliver strong structured-code context with far fewer tokens and tool calls than naive file exploration, but they are an architectural step beyond MergeLearn’s current lightweight Git-first loop. That makes Tree-sitter a credible roadmap item, not an MVP dependency. citeturn17academia39turn1academia49

### Secret scanning, snippet redaction, and privacy tooling

For redaction and secret handling, Secretlint is the strongest Node-native option among the surveyed tools. Its own documentation describes it as a pluggable linting tool to prevent committing credentials, and it requires Node 22+ for the current installation guidance. The repo briefing already notes that Secretlint integration was intentionally deferred because MergeLearn currently targets Node 20. Outside Node, Yelp’s `detect-secrets` and Gitleaks are the most relevant mature alternatives; both are widely used secret-detection tools designed to detect and prevent credentials leaking into code. GitHub’s push protection documentation reinforces the broader principle: preventing secrets from being propagated is better than finding them after the fact. fileciteturn0file0 citeturn3view0turn2search1turn2search2turn7search0turn7search1

The empirical literature also matters here. A comparative study of secret-detection tools found substantial trade-offs between precision and recall, and a large benchmark dataset shows how common and diverse real secrets are in software artefacts. Newer work such as IssueGuard further shows that snippets, logs, and issue text are active leakage channels, not edge cases. For MergeLearn, that means the self-check feature must treat prompts, answers, Markdown, MCP payloads, PR comments, and telemetry as potential disclosure surfaces. citeturn2academia48turn2academia49turn7academia58turn7academia51

### Learning-science and UX signals for code comprehension

The strongest pedagogical signal is retrieval practice. Across decades of work, Roediger, Karpicke, and others show that repeated retrieval improves longer-term retention more than repeated study. In programming education specifically, “Explain in Plain English” style questions are strongly associated with programming proficiency, and newer work suggests that code-comprehension tasks remain important even in the LLM era because developers increasingly need to understand and evaluate generated code rather than merely produce it. citeturn9search0turn9search2turn9search1turn23search0turn23search1turn9academia59turn23search3turn23academia27

That yields concrete UX guidance for MergeLearn. Questions should ask the developer to recall purpose, risk, and impact from the packet, not just to reread it. Answers should be hidden initially, either behind a collapsed block in Markdown or withheld in interactive flows until the user commits to an answer. Difficulty labels should reflect expected abstraction level rather than trivia value. Evidence links should point back to changed file paths, risk hotspots, or snippet IDs so that the tool remains grounded and auditable. These are design inferences from the learning literature and from the repo’s own trust model. citeturn9search0turn9search2turn23search0turn9academia59turn5search1turn5search6

### Tool-choice comparison

| Need | Best MVP choice | Why | Good alternatives | When to upgrade |
|---|---|---|---|---|
| Git-aware diff parsing | `parse-git-diff` | Already aligned with current repo and preserves Git diff semantics | `parse-diff`, `jsdiff` | Only switch if parser limitations become a bottleneck |
| Runtime output contract | `zod` | Already in repo; TypeScript-first validation with type inference | Valibot, TypeBox | Switch only for performance or generated-schema needs |
| TS AST enrichment | `ts-morph` | Easiest TypeScript project-aware API | `typescript-estree`, `@babel/parser` | Use when concept questions need symbol-level grounding |
| Multi-language AST | `tree-sitter` | Incremental, robust, broad language support | language-specific parsers, Semgrep | Use after MVP if non-TS repos are a priority |
| Secret scanning | Current redactor + optional Secretlint later | Fits existing local model and planned Node upgrade | Gitleaks, detect-secrets | Add stronger scanning when Node baseline rises or enterprise demand appears |
| CLI interactivity | `prompts` | Mature, async, testable question flow in Node | Enquirer, Ink-based UI | Use if interactive quiz mode becomes a first-class CLI feature |
| MCP interactivity | Existing tools + optional MCP prompts | Reuses current transport and structured outputs | Separate quiz tool | Add prompts later for slash-command style UX |

The `prompts` package is particularly appropriate for any optional CLI quiz mode because it is asynchronous, testable, and designed for chained interactive prompts. For MCP, the protocol itself already supports prompts as user-controlled templates, and the TypeScript SDK supports tools, resources, and prompts under a common server model. That means MergeLearn does **not** need a new protocol to support interactive revision; it needs a better data contract first. citeturn21search0turn5search1turn12view3turn12view1

## Recommended schema and experience

### JSON contract for `ChangeContext.selfCheck`

The recommended contract is intentionally explicit. Each question should declare what kind of task it is, which evidence it depends on, whether source exposure is involved, how difficult it is, and how the answer was produced.

```ts
// src/core/schema.ts
import * as z from "zod";

export const evidencePointerSchema = z.object({
  kind: z.enum([
    "file",
    "risk-hotspot",
    "blast-radius-hint",
    "repo-context",
    "snippet",
    "diff-hunk"
  ]),
  id: z.string(),               // stable local identifier
  path: z.string().optional(),  // file path if applicable
  startLine: z.number().int().positive().optional(),
  endLine: z.number().int().positive().optional(),
  label: z.string().optional()  // short human description
});

export const selfCheckQuestionSchema = z.object({
  id: z.string(),
  kind: z.enum([
    "concept",
    "multiple-choice",
    "cloze",
    "repo-tip",
    "explain-purpose",
    "review-order",
    "impact"
  ]),
  prompt: z.string(),
  answer: z.union([
    z.string(),
    z.array(z.string()),
    z.object({
      value: z.string(),
      acceptable: z.array(z.string()).default([])
    })
  ]),
  choices: z.array(z.string()).optional(),
  difficulty: z.enum(["easy", "medium", "hard"]).default("medium"),
  evidence: z.array(evidencePointerSchema).min(1),
  provenance: z.object({
    generator: z.enum(["deterministic", "snippet-derived", "llm-assisted"]),
    derivedFrom: z.array(z.enum([
      "files",
      "riskHotspots",
      "blastRadiusHints",
      "repoContext",
      "sourceSnippets",
      "rawDiff"
    ])).min(1),
    ruleId: z.string(),
    version: z.string()
  }),
  privacy: z.object({
    containsSource: z.boolean().default(false),
    requiresSnippetsOptIn: z.boolean().default(false),
    redactionApplied: z.boolean().default(false)
  }),
  grading: z.object({
    mode: z.enum(["exact", "case-insensitive", "set-match", "manual-review"]),
    rationale: z.string().optional()
  }),
  ui: z.object({
    defaultExpanded: z.boolean().default(false),
    showAnswerCollapsed: z.boolean().default(true),
    tags: z.array(z.string()).default([])
  }).default({})
});

export const changeContextSchema = z.object({
  // existing fields...
  selfCheck: z.array(selfCheckQuestionSchema).default([])
});
```

This schema fits the current repository architecture because the repo already uses Zod as the public contract layer, and the official MCP TypeScript SDK accepts tool and prompt schemas through a standard-schema compatible path. In practice, that means the same shape can power CLI JSON, Markdown rendering, and MCP responses without divergence. fileciteturn0file0 citeturn11view0turn12view3

### Example `selfCheck` payload

```json
{
  "selfCheck": [
    {
      "id": "q-review-order-auth-config",
      "kind": "review-order",
      "prompt": "Which changed file should you review first, and why?",
      "answer": {
        "value": "src/auth/config.ts",
        "acceptable": ["auth/config.ts"]
      },
      "difficulty": "easy",
      "evidence": [
        {
          "kind": "risk-hotspot",
          "id": "risk-2",
          "path": "src/auth/config.ts",
          "label": "config-change"
        }
      ],
      "provenance": {
        "generator": "deterministic",
        "derivedFrom": ["riskHotspots", "files"],
        "ruleId": "review-order.highest-risk-path",
        "version": "1"
      },
      "privacy": {
        "containsSource": false,
        "requiresSnippetsOptIn": false,
        "redactionApplied": false
      },
      "grading": {
        "mode": "case-insensitive"
      },
      "ui": {
        "defaultExpanded": false,
        "showAnswerCollapsed": true,
        "tags": ["risk", "review"]
      }
    },
    {
      "id": "q-cloze-sanitise-token",
      "kind": "cloze",
      "prompt": "Fill the blank: the changed function now calls `_____` before writing the response.",
      "answer": {
        "value": "sanitiseHeaders",
        "acceptable": ["sanitizeHeaders"]
      },
      "difficulty": "medium",
      "choices": [
        "sanitiseHeaders",
        "writeHeaders",
        "parseHeaders",
        "normaliseResponse"
      ],
      "evidence": [
        {
          "kind": "snippet",
          "id": "snippet-1",
          "path": "src/http/response.ts",
          "startLine": 41,
          "endLine": 49,
          "label": "bounded redacted snippet"
        }
      ],
      "provenance": {
        "generator": "snippet-derived",
        "derivedFrom": ["sourceSnippets"],
        "ruleId": "cloze.identifier-callsite",
        "version": "1"
      },
      "privacy": {
        "containsSource": true,
        "requiresSnippetsOptIn": true,
        "redactionApplied": true
      },
      "grading": {
        "mode": "exact"
      },
      "ui": {
        "defaultExpanded": false,
        "showAnswerCollapsed": true,
        "tags": ["snippet", "comprehension"]
      }
    }
  ]
}
```

### Recommended question families

The best MVP question families are the ones that are already grounded in current packet evidence and do not require speculative program analysis.

| Kind | Default-safe | Data source | Example |
|---|---|---|---|
| `review-order` | Yes | `riskHotspots` + `files` | “Which file should you review first, and why?” |
| `impact` | Yes | `blastRadiusHints` + `repoContext` | “Which sibling or dependent path is most likely affected?” |
| `concept` | Yes | `files` + `repoContext` | “Which production file changed without a nearby test update?” |
| `repo-tip` | Yes | `repoContext` + classification | “What local convention suggests where a test should live?” |
| `multiple-choice` | Usually | Any deterministic evidence | “Which risk category was triggered by this diff?” |
| `explain-purpose` | Usually | summary + bounded evidence | “In one sentence, what behavioural change does this patch appear to make?” |
| `cloze` | No, opt-in | `sourceSnippets` only | “Fill the blank: this helper now returns `____`.” |

The programming-education literature suggests that higher-level explanation tasks are especially valuable for building comprehension rather than rote token recall. So MergeLearn should use cloze questions sparingly and use purpose, impact, and review-order prompts as the core learning loop. citeturn23search0turn23search1turn9academia59turn23academia27

### UX patterns for presentation

In Markdown, the packet should show a compact question list with difficulty, tags, and evidence references, followed by a separately titled “Answers” block that is visually or structurally collapsible when the target surface supports it. In terminal-only output, the answer block should be printed later in the packet, not inline after each question. That preserves retrieval practice better than immediate answers. In JSON and MCP responses, answers should remain present in the contract but marked for deferred display by the `ui.showAnswerCollapsed` hint. citeturn9search0turn9search2turn5search1turn5search6

For MCP, there are two good patterns. The MVP pattern is to keep using the current analyse tools and include `selfCheck` in the normal response. The richer pattern is to also advertise optional MCP prompts such as “quiz me on this packet” or “explain answers with evidence”, because MCP prompts are designed to be user-controlled and discoverable, for example as slash commands. Use prompts only as an enhancement layer; the canonical data must remain in `ChangeContext`. citeturn12view3turn5search1turn5search6

## Architecture and implementation

### Proposed architecture

```mermaid
flowchart TD
    A[CLI or MCP request] --> B[collectChangeContext]
    B --> C[Git evidence]
    B --> D[File classification]
    B --> E[Risk hotspots]
    B --> F[Blast radius hints]
    B --> G[Repo context]
    B --> H[Optional snippets]
    H --> I[Redaction]
    C --> J[generateSelfCheck]
    D --> J
    E --> J
    F --> J
    G --> J
    I --> J
    J --> K[ChangeContext.selfCheck]
    K --> L[JSON output]
    K --> M[Markdown renderer]
    K --> N[MCP tool response]
    N --> O[Optional MCP prompt-driven quiz]
```

This architecture preserves the current dependency order described in the repository briefing: deterministic evidence first, schema contract next, then tests, then CLI/MCP exposure and rendering. It also matches the handoff recommendation that `selfCheck` should be generated as structured data first and only then rendered. fileciteturn0file0 fileciteturn0file1

### Detailed data flow

```mermaid
sequenceDiagram
    participant U as User or Agent
    participant CLI as CLI / MCP
    participant Core as diffCollector
    participant Gen as selfCheck generator
    participant Rend as Markdown / JSON / MCP

    U->>CLI: analyse repo or branch diff
    CLI->>Core: collectChangeContext(options)
    Core->>Core: gather files, risks, context, snippets
    Core->>Gen: generateSelfCheck(baseContext, privacyOpts)
    Gen->>Gen: derive safe questions
    Gen->>Gen: if snippets opt-in, derive cloze/MCQ from redacted snippets
    Gen-->>Core: selfCheck[]
    Core-->>Rend: ChangeContext with selfCheck
    Rend-->>U: packet with hidden answers / structured JSON
```

### Integration points

The cleanest integration point is **inside the final assembly stage of `collectChangeContext`**, after `files`, `riskHotspots`, `blastRadiusHints`, `repoContext`, `sourceSnippets`, and `rawDiff` have already been computed and validated, but before the context is passed to renderers or returned through MCP. That ensures self-check generation has one stable view of the packet and does not have to duplicate Git or filesystem work. fileciteturn0file0

The concrete file additions and edits should look like this:

| Change | Purpose |
|---|---|
| `src/core/selfCheck.ts` | Deterministic generation engine and rule catalogue |
| `src/core/schema.ts` | Add `selfCheckQuestionSchema`, `evidencePointerSchema`, and `selfCheck` field |
| `src/core/types.ts` | Export inferred types |
| `src/core/diffCollector.ts` | Call `generateSelfCheck()` during context assembly |
| `src/core/renderMarkdown.ts` | Render questions and collapsed answers from structured data |
| `src/cli.ts` | Add flags such as `--self-check`, `--max-self-check`, `--interactive-self-check` |
| `src/mcp.ts` | Return structured `selfCheck`; optionally later register prompts |
| `tests/core/selfCheck.test.ts` | Rule-level and stability tests |
| `tests/core/renderMarkdown.test.ts` | Golden snapshots for question rendering |
| `tests/cli/cli.test.ts` | CLI flags and output checks |
| `tests/mcp/mcpServer.test.ts` | Structured output checks in MCP responses |

### Suggested algorithms

For the MVP, generation should be deterministic and sort-driven. Each rule should enumerate candidate questions, score them, sort them stably, then emit the top N. No random choice should be used, because the repo’s golden-test and advisory-trust model rely on stable outputs. fileciteturn0file0 fileciteturn0file1

A good rule pipeline is:

1. Build an intermediate pool of **evidence facts** from files, risks, repo context, blast radius, and snippets.
2. Run safe deterministic rules first: review-order, missing tests, dependency/config changes, sibling reuse hints, affected-path questions.
3. If snippets are enabled, create snippet candidates from already-redacted bounded snippets.
4. For each snippet candidate, tokenise and choose allowed blank targets from identifiers or literals that are neither secrets nor obviously unstable trivia.
5. Generate distractors from nearby symbols, sibling-file names, or same-class identifiers; otherwise skip MCQ generation rather than fabricate weak distractors.
6. Cap the set to a small number, e.g. three to seven questions. citeturn22search0turn21search0turn4view0turn17search1

### Pseudocode

```ts
export function generateSelfCheck(ctx: ChangeContext, opts: SelfCheckOptions): SelfCheckQuestion[] {
  const questions: SelfCheckQuestion[] = [];

  const facts = collectFacts(ctx);

  questions.push(...generateReviewOrderQuestions(facts));
  questions.push(...generateRiskQuestions(facts));
  questions.push(...generateRepoTipQuestions(facts));
  questions.push(...generateImpactQuestions(facts));

  if (opts.includeSnippets && ctx.sourceSnippets?.length) {
    const redacted = ctx.sourceSnippets.map(applyRedactionGuards);
    questions.push(...generateClozeQuestions(redacted, facts));
    questions.push(...generateSnippetMcqQuestions(redacted, facts));
  }

  return dedupeQuestions(questions)
    .filter(q => privacyAllows(q, opts))
    .sort(stableQuestionSort)
    .slice(0, opts.maxQuestions ?? 5);
}
```

### Example TypeScript implementation sketch

```ts
// src/core/selfCheck.ts
import { ChangeContext, SelfCheckQuestion } from "./types";

export function generateReviewOrderQuestions(ctx: ChangeContext): SelfCheckQuestion[] {
  const highestRisk = [...ctx.riskHotspots]
    .sort((a, b) => severityRank(b.level) - severityRank(a.level) || a.evidencePath.localeCompare(b.evidencePath))[0];

  if (!highestRisk) return [];

  return [{
    id: `review-order:${highestRisk.evidencePath}`,
    kind: "review-order",
    prompt: "Which changed file should you review first, and why?",
    answer: { value: highestRisk.evidencePath, acceptable: [stripLeadingSrc(highestRisk.evidencePath)] },
    difficulty: "easy",
    evidence: [{
      kind: "risk-hotspot",
      id: highestRisk.evidencePath,
      path: highestRisk.evidencePath,
      label: highestRisk.category
    }],
    provenance: {
      generator: "deterministic",
      derivedFrom: ["riskHotspots", "files"],
      ruleId: "review-order.highest-risk-path",
      version: "1"
    },
    privacy: {
      containsSource: false,
      requiresSnippetsOptIn: false,
      redactionApplied: false
    },
    grading: { mode: "case-insensitive" },
    ui: { showAnswerCollapsed: true, tags: ["risk", "review"] }
  }];
}
```

### Cloze generation rules

Cloze generation is the highest-risk part of the MVP and should therefore be narrow.

A practical safe rule set is:

| Rule | Keep | Reject |
|---|---|---|
| Target type | function names, helper identifiers, enum members, booleans, obvious string constants | secrets, hex blobs, UUID-like strings, emails, URLs with credentials, long literals |
| Length | 3–40 chars | 1–2 chars, excessively long or minified tokens |
| Source | redacted snippets only | raw diff or raw file lines |
| Context | single changed line plus limited neighbouring lines | large multi-line spans |
| Question shape | one blank only | multiple blanks or ambiguous blanks |
| Answering | exact/case-insensitive match | semantic free text |

This is deliberately more conservative than what is technically possible because the handoff report is right: one bad answer field that contains a redacted secret leaks more than the visible snippet itself. fileciteturn0file1 citeturn3view0turn2search1turn2search2

## Privacy, legal, and security posture

### Privacy and data-protection principles

MergeLearn’s current privacy model is strong: local Git and filesystem reads only, read-only Git allow-listing, optional raw diff, optional bounded snippets, best-effort redaction, path validation, and confinement for MCP clients. The self-check feature should preserve those invariants, not weaken them. In particular, the default packet should remain source-minimising, and the burden of opting into source-derived questions should remain explicit. fileciteturn0file0

That design is also consistent with external privacy guidance. ICO guidance on data minimisation says personal data should be adequate, relevant, and limited to what is necessary, while purpose limitation requires that data not be reused beyond the stated purpose without justification. In MergeLearn terms, that means question generation should use the minimum evidence needed to produce a useful learning prompt, should not expand source exposure by default, and should not retain raw source-derived self-check artefacts longer than needed. citeturn8search0turn8search2turn8search4turn8search1

### Legal considerations

If MergeLearn only analyses repositories the user already has lawful access to and keeps processing local, the main legal issues are confidentiality, employment/IP policy compliance, and accidental handling of personal data or credentials embedded in code, comments, or configs. The legal risk rises sharply if the tool starts shipping snippets into external APIs, persistent cloud logs, or PR comments visible beyond the original working environment. fileciteturn0file0 citeturn8search0turn8search4turn13search0turn13search1turn15search0

There is also a licensing/copyright edge case if the feature is ever extended to incorporate externally sourced code examples or online documentation into answer explanations. GitHub’s published discussion of Copilot acknowledges that exact or near-exact matches to training material can create copyright risk in some circumstances, and the Stack Overflow licence literature shows that copied code snippets often carry attribution and licence obligations that developers neglect in practice. For MergeLearn, the safe policy is simple: self-check answers and explanations should come from the analysed repository’s own evidence unless the user has explicitly configured an external retrieval source and accepted the relevant policy implications. citeturn13search1turn13academia57turn13academia58

### Redaction best practices

The best redaction posture for this feature is:

1. Redact **before** any quizzing transformations.
2. Never select a blank target from a token already flagged as sensitive or suspicious.
3. Carry explicit `privacy.containsSource` and `privacy.redactionApplied` metadata on each question.
4. Avoid copying raw diff hunks into prompts unless the user has enabled snippets.
5. Keep answer strings short and bounded, and reject answers with secret-like entropy or patterns.
6. If a question cannot be generated safely, skip it rather than degrade privacy. citeturn7search0turn7search1turn3view0turn2search1turn2search2turn2academia48

### Threat model

| Threat | Likely path | Consequence | Mitigation |
|---|---|---|---|
| Secret leaks in prompts or answers | Snippet-derived cloze selects a secret token | Credential exposure in JSON/Markdown/MCP | Redact first, secret-pattern deny-list, privacy tests |
| Overexposure in CI artefacts or PR comments | Markdown packet posted outside local machine | Repository or customer-code disclosure | Default-safe questions only in CI; snippet questions opt-in only |
| Insecure telemetry | Packet or answer text logged remotely | Silent code leakage | No content telemetry by default; count-only metrics if enabled |
| Prompt injection via MCP client flow | Client asks tool to reveal answers or raw source | Disclosure beyond intended UX | Keep answers in structured data; client decides display; honour snippet gates |
| Unstable or low-quality questions | Non-deterministic generation or weak distractors | Loss of trust | Stable sorting, rule IDs, unit tests, skip weak candidates |
| External LLM leakage | Future explanation layer sends source outward | Contractual/privacy risk | Explicit opt-in, vendor-specific controls, send redacted grounded evidence only |

The repo’s local-first design already reduces the blast radius compared with cloud-first tools. That is strategically valuable and should be preserved. fileciteturn0file0 citeturn13search0turn15search0

## Testing, rollout, compatibility, and milestones

### Testing strategy

The self-check feature needs three kinds of testing beyond normal unit coverage. First, rule-generation tests should assert correctness and determinism: the same fixture repo and diff should always generate the same ordered questions. Second, renderer and transport tests should assert that JSON, Markdown, CLI, and MCP surfaces all expose the same underlying question objects. Third, privacy tests should aggressively probe for leaks, especially secret-like strings appearing in cloze answers after redaction. The repo already has good precedent for this style of testing through its diff collection, redaction, rendering, CLI, and MCP suites. fileciteturn0file0 fileciteturn0file1

A sensible test matrix is:

| Test type | What to verify |
|---|---|
| Unit | Each rule emits correct question/evidence/provenance |
| Golden | Markdown shape, ordering, hidden-answer placement |
| Integration | `collectChangeContext()` includes `selfCheck` in JSON and Markdown |
| MCP contract | Tool results include `selfCheck` and remain schema-valid |
| Privacy regression | No secret-like token can become a visible answer |
| Fuzzing | Random identifiers, literals, Unicode, CRLF, minified lines, strange diff headers |
| Snapshot stability | Same input diff yields identical output across runs |

For fuzzing, the most valuable target is the cloze-generation path. Feed it identifiers with long entropy-heavy strings, credential-like prefixes, embedded URLs, PEM fragments, escaped JSON, unusual whitespace, and pathological Unicode. The expected behaviour should be “skip question” far more often than “best effort”. citeturn2academia49turn2academia48turn7academia58

### Deployment and rollout

The feature should launch behind an opt-in feature flag such as `--self-check structured` or a config key like `selfCheck.mode = "structured"`, while preserving current output as the default for one release. Snippet-derived questions should be gated separately behind the existing snippet opt-in path so that enterprise or CI users can enable structured self-checks without ever enabling source-derived questions. fileciteturn0file0 fileciteturn0file1

Telemetry, if added at all, should follow the strictest local-first interpretation of the product. The safest default is no outbound telemetry. If the team wants adoption signals, log only anonymous counters such as number of generated questions by type, number skipped for privacy, and renderer path used. Do not send prompts, answers, file paths, snippets, or diff text. This is consistent with data-minimisation guidance and with conservative examples from other coding tools that explicitly exclude code and file paths from operational telemetry. citeturn8search0turn8search4turn15search0

### Backward compatibility and migration

Backward compatibility is straightforward if `selfCheck` is added as an optional array with a default empty value. Existing consumers of JSON can ignore it safely, while new renderers and MCP clients can take advantage of it. The only breaking change to avoid is changing the shape or semantics of existing packet sections while introducing self-checks. Markdown can keep a “Learning self-check” heading but should source its contents from the new field. citeturn11view0turn0file1

A practical migration sequence is:

- add the schema field and types with an empty default;
- move hardcoded Markdown Q/A into a generated `selfCheck` field;
- update renderers to prefer structured data;
- update CLI/MCP tests and golden files;
- document the new field in README and MCP setup notes;
- deprecate the old hardcoded renderer path. fileciteturn0file0 fileciteturn0file1

### Suggested code-change checklist

- [ ] Add `evidencePointerSchema` and `selfCheckQuestionSchema` to `src/core/schema.ts`.
- [ ] Add `selfCheck: []` to `ChangeContext` with backward-compatible defaulting.
- [ ] Create `src/core/selfCheck.ts` with deterministic rule registry and stable sorting.
- [ ] Generate concept, review-order, repo-tip, and impact questions from existing evidence.
- [ ] Add privacy-gated cloze and MCQ generation from already-redacted snippets only.
- [ ] Change `renderMarkdown.ts` to render prompts and answers separately.
- [ ] Add CLI flags for count limits and interactive self-check mode.
- [ ] Return structured `selfCheck` in both MCP analyse tools.
- [ ] Add unit, integration, renderer, MCP, and privacy regression tests.
- [ ] Update docs, examples, and golden Markdown output.
- [ ] Keep all self-check generation deterministic and local by default.
- [ ] Defer AST-heavy and LLM-heavy enhancements until the deterministic loop proves useful. fileciteturn0file0 fileciteturn0file1

### Estimated effort and milestones

For a small codebase with an existing TypeScript contract and strong tests, a realistic **two-to-four week MVP** is:

| Window | Deliverable |
|---|---|
| Days 1–3 | Schema addition, types, empty-field plumbing, fixture updates |
| Days 4–7 | Deterministic concept/review-order/repo-tip generation |
| Week 2 | Markdown, JSON, CLI, and MCP integration; golden tests |
| Week 3 | Privacy-gated cloze/MCQ generation, leak guards, fuzz harness |
| Week 4 | Dogfooding, docs, feature flag rollout, small UX refinements |

That estimate assumes no AST layer in the MVP and no new external services. It is supported by the repo’s current small size, clear module boundaries, and existing test harness. fileciteturn0file0 fileciteturn0file1

A sensible **three-to-six month roadmap** is to add, in order, TypeScript-aware symbol grounding with `ts-morph`, multi-language parsing with `tree-sitter`, richer MCP prompt flows, answer-checking rubrics for free-text “explain purpose” responses, optional LLM explanations over grounded evidence, and eventually semantic or graph-backed question generation for larger monorepos. The key is to keep those as layered enhancements rather than letting them replace the deterministic base. citeturn4view0turn17search1turn1search0turn17academia39turn12view3turn5search1

## Final recommendation

MergeLearn should implement structured self-checks now, but it should do so in the narrowest, most disciplined way possible: **schema-backed, evidence-linked, privacy-aware, deterministic, and source-minimising by default**. That directly repairs the current honesty gap in the product, strengthens the MCP story without inventing new protocol surface area, and differentiates MergeLearn from generic AI code reviewers by making revision and comprehension a first-class, inspectable object in the packet. fileciteturn0file0 fileciteturn0file1

The guiding product rule should be simple: **teach the developer to reason about the change, do not pretend to replace that reasoning**. The research on code-comprehension pedagogy, the benchmark evidence on current AI review limits, and the repo’s current trust model all point in the same direction. Structured self-check is therefore not an add-on. It is the missing core feature that makes MergeLearn’s educational promise true. citeturn23search0turn9academia59turn18academia24turn6academia52