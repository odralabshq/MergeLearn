# PR Guard Design Review

## Verdict
The lightweight PR-understanding check is the right simpler OSS direction. The market is crowded with AI review bots, but teams still need a low-friction way to ensure humans understand AI-assisted changes before merge.

## Research signals used
- GitHub required status checks can make an Action job blocking without the product managing branch protection.
- `pull_request` with `edited` events supports the PR-body answer loop; this keeps v1 service-free and auditable.
- GitHub security guidance treats `pull_request_target` as privileged. The default workflow should avoid it.
- AI code-review tools already compete on finding bugs; this branch differentiates on human understanding and answer evidence.

## Accepted design choices
- Use PR body as the v1 source of truth for answers.
- Keep advisory mode as the default adoption path.
- Make blocking mode optional and conservative.
- Reuse the existing deterministic MergeLearn analyzer instead of creating a parallel package architecture.
- Use stable question-set IDs derived from diff evidence so stale answers fail after meaningful changes.
- Keep LLM integration out of v1 implementation. The extension point remains conceptual only.

## Design changes from the source spec
- The implementation stays inside the existing `mergelearn` CLI as `mergelearn guard` instead of renaming the package immediately.
- The config parser supports the v1 subset only: mode, question count/difficulty, blocking answer rules, and output toggles.
- Answer checking uses completion/min-length semantics only. It does not grade correctness for short answers.
- Public PR evaluation is implemented as a script and was run on a small sample; larger release evaluation can be repeated before tagging.

## Product risks
- Blocking mode can become performative if teams paste shallow answers. The README states this limitation explicitly.
- If managers use answer quality as surveillance, developers may resist adoption. V1 stores local reports only and exposes no analytics.
- GitHub Action installation builds from source in the action path. For a polished release, commit a version tag and consider a prebuilt dist or release artifact strategy.

## Human decisions still needed
- Whether to rename the repo/package to `mergelearn-guard`.
- Which OSI license to use for the open-source release.
- Whether to publish this branch as the public default repo or keep it as a branch/package mode inside MergeLearn.
