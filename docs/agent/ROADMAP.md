# ROADMAP

## Phase 0: Project setup and research consolidation
Status: Tested

Deliverables:
- Create project memory docs.
- Inspect repository.
- Decide stack.
- Research OSS components.
- Create architecture proposal.
- Ask Opus/Kiro for critique.

## Phase 1: CLI skeleton and Git diff collector
Status: Tested

Deliverables:
- CLI command to analyze current changes.
- Git diff collector.
- Changed file list and basic classification.
- Unit and fixture integration tests.

## Phase 2: Deterministic Markdown packet renderer
Status: In progress

Deliverables:
- Compact deterministic report.
- Basic summary, risk flags, review order, uncertainty.
- Golden snapshot tests.
- Thin deterministic self-check and why-it-matters framing pulled forward from later learning phase.
- Early dogfood on this repository after first local commit.

## Phase 3: MCP server skeleton
Status: Not started

Deliverables:
- MCP tool `analyze_current_changes`.
- Shared core logic with CLI.
- MCP smoke test or documented manual verification.

## Phase 4: Risk heuristics and blast radius
Status: Not started

Deliverables:
- Transparent risk categories and reasons.
- Nearby tests detection.
- Import/reference search.
- Review focus ordering.

## Phase 5: Optional LLM enhancement layer
Status: Deferred

Deliverables:
- Configurable provider/model.
- Secret redaction.
- Mocked tests.
- Local/no-LLM mode remains supported.
