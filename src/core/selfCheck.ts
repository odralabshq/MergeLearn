import { redactSecrets } from './redact.js';
import type { BlastRadiusHint, ChangedFile, EvidencePointer, RepoContextSummary, RepoTip, RiskHotspot, SelfCheckQuestion, SourceSnippet } from './types.js';

type SelfCheckInput = {
  files: ChangedFile[];
  riskHotspots: RiskHotspot[];
  blastRadiusHints: BlastRadiusHint[];
  repoContext: RepoContextSummary[];
  sourceSnippets: SourceSnippet[];
  repoTips: RepoTip[];
};

const RISK_RANK: Record<RiskHotspot['level'], number> = { high: 3, medium: 2, low: 1 };
const CODE_LANGUAGES = new Set(['typescript', 'javascript', 'python', 'go', 'rust', 'java', 'ruby']);
const SAFE_IDENTIFIER = /^[A-Za-z_$][A-Za-z0-9_$]{2,39}$/;
const KEYWORDS = new Set([
  'const', 'let', 'var', 'function', 'return', 'export', 'import', 'from', 'class',
  'interface', 'type', 'async', 'await', 'true', 'false', 'null', 'undefined', 'new',
  'this', 'public', 'private', 'protected', 'static', 'extends', 'implements',
]);

function pointer(kind: EvidencePointer['kind'], id: string, path?: string, label?: string, startLine?: number, endLine?: number): EvidencePointer {
  return { kind, id, path, label, startLine, endLine };
}

function answer(value: string, acceptable: string[] = []): SelfCheckQuestion['answer'] {
  return { value, acceptable: acceptable.filter((item) => item && item !== value) };
}

function deterministicBase(ruleId: string, derivedFrom: SelfCheckQuestion['provenance']['derivedFrom']): Pick<SelfCheckQuestion, 'provenance' | 'privacy'> {
  return {
    provenance: { generator: 'deterministic', derivedFrom, ruleId, version: '1' },
    privacy: { containsSource: false, requiresSnippetsOptIn: false, redactionApplied: false },
  };
}

function snippetBase(ruleId: string): Pick<SelfCheckQuestion, 'provenance' | 'privacy'> {
  return {
    provenance: { generator: 'snippet-derived', derivedFrom: ['sourceSnippets'], ruleId, version: '1' },
    privacy: { containsSource: true, requiresSnippetsOptIn: true, redactionApplied: true },
  };
}

function sortRisks(risks: RiskHotspot[]): RiskHotspot[] {
  return [...risks].sort((a, b) => RISK_RANK[b.level] - RISK_RANK[a.level]
    || a.evidence.localeCompare(b.evidence)
    || a.category.localeCompare(b.category));
}

function isUnsafeToken(token: string): boolean {
  const normalized = token.trim();
  if (!SAFE_IDENTIFIER.test(normalized)) return true;
  if (KEYWORDS.has(normalized)) return true;
  if (/redacted|secret|token|password|api.?key|credential/i.test(normalized)) return true;
  if (redactSecrets(normalized) !== normalized) return true;
  if (/^[A-Fa-f0-9]{16,}$/.test(normalized)) return true;
  if (/^[A-Za-z0-9_-]{24,}$/.test(normalized)) return true;
  return false;
}

function safeAnswer(value: string, acceptable: string[] = []): SelfCheckQuestion['answer'] | undefined {
  if (isUnsafeToken(value)) return undefined;
  const safeAcceptable = acceptable.filter((item) => !isUnsafeToken(item));
  return answer(value, safeAcceptable);
}

function reviewOrderQuestion(input: SelfCheckInput): SelfCheckQuestion[] {
  const risk = sortRisks(input.riskHotspots)[0];
  if (!risk) return [];
  return [{
    id: `selfcheck:review-order:${risk.evidence}`,
    kind: 'review-order',
    prompt: 'Which changed file should you review first, and why?',
    answer: answer(risk.evidence, [risk.category]),
    difficulty: risk.level === 'high' ? 'easy' : 'medium',
    evidence: [pointer('risk-hotspot', `risk:${risk.evidence}:${risk.category}`, risk.evidence, risk.category)],
    ...deterministicBase('review-order.highest-risk-path', ['riskHotspots', 'files']),
    grading: { mode: 'case-insensitive' },
    tags: ['risk', 'review'],
  }];
}

function missingTestQuestion(input: SelfCheckInput): SelfCheckQuestion[] {
  const risk = sortRisks(input.riskHotspots).find((item) => item.category === 'prod-code-without-test');
  if (!risk) return [];
  return [{
    id: `selfcheck:missing-test:${risk.evidence}`,
    kind: 'concept',
    prompt: 'Which production change most needs a targeted test or existing nearest-test run?',
    answer: answer(risk.evidence),
    difficulty: 'easy',
    evidence: [pointer('risk-hotspot', `risk:${risk.evidence}:${risk.category}`, risk.evidence, risk.category)],
    ...deterministicBase('concept.prod-without-test', ['riskHotspots', 'repoContext']),
    grading: { mode: 'case-insensitive' },
    tags: ['tests', 'confidence'],
  }];
}

function impactQuestion(input: SelfCheckInput): SelfCheckQuestion[] {
  const hint = [...input.blastRadiusHints].sort((a, b) => a.sourcePath.localeCompare(b.sourcePath))[0];
  if (!hint || hint.relatedPaths.length === 0) return [];
  return [{
    id: `selfcheck:impact:${hint.sourcePath}`,
    kind: 'impact',
    prompt: `Which tracked path should you inspect for possible impact from ${hint.sourcePath}?`,
    answer: answer(hint.relatedPaths[0], hint.relatedPaths.slice(1, 3)),
    difficulty: 'medium',
    evidence: [pointer('blast-radius-hint', `blast-radius:${hint.sourcePath}`, hint.sourcePath, hint.reason)],
    ...deterministicBase('impact.first-blast-radius-related-path', ['blastRadiusHints']),
    grading: { mode: 'case-insensitive' },
    tags: ['blast-radius', 'review'],
  }];
}

function repoTipQuestion(input: SelfCheckInput): SelfCheckQuestion[] {
  const tip = input.repoTips[0];
  if (!tip) return [];
  return [{
    id: `selfcheck:repo-tip:${tip.id}`,
    kind: 'repo-tip',
    prompt: 'Which repo-specific tip is most actionable for this change?',
    answer: answer(tip.message),
    difficulty: 'easy',
    evidence: [tip.evidence],
    ...deterministicBase('repo-tip.first-evidence-backed-tip', ['repoContext', 'files']),
    grading: { mode: 'manual-review', rationale: 'Repo tips are sentence-level guidance, not exact code tokens.' },
    tags: ['repo-tip'],
  }];
}

function contextualDenyTokens(input: SelfCheckInput): Set<string> {
  const values = [process.env.USER, process.env.USERNAME, process.env.LOGNAME]
    .filter((value): value is string => Boolean(value));
  const pathSegments = [...input.files.map((file) => file.path), ...input.sourceSnippets.map((snippet) => snippet.path)]
    .flatMap((item) => item.split(/[\\/._-]+/g));
  return new Set([...values, ...pathSegments].filter((item) => item.length >= 3).map((item) => item.toLowerCase()));
}

function linePathDenyTokens(line: string): Set<string> {
  const pathLikes = line.match(/[A-Za-z0-9_$.-]+(?:[\\/][A-Za-z0-9_$.-]+)+/g) ?? [];
  return new Set(pathLikes.flatMap((item) => item.split(/[\\/._-]+/g)).filter((item) => item.length >= 3).map((item) => item.toLowerCase()));
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function blankIdentifier(line: string, token: string): string {
  return line.replace(new RegExp(`(?<![A-Za-z0-9_$])${escapeRegExp(token)}(?![A-Za-z0-9_$])`, 'g'), '____');
}

function hashString(value: string): number {
  let hash = 0;
  for (const char of value) hash = ((hash << 5) - hash + char.charCodeAt(0)) | 0;
  return Math.abs(hash);
}

function stableChoices(answerValue: string, candidates: string[], key: string): string[] | undefined {
  const unique = [answerValue, ...candidates.filter((item) => item !== answerValue)]
    .filter((item, index, values) => values.indexOf(item) === index)
    .slice(0, 4);
  if (unique.length < 3) return undefined;
  const sorted = [...unique].sort((a, b) => hashString(`${key}:${a}`) - hashString(`${key}:${b}`) || a.localeCompare(b));
  if (sorted[0] === answerValue) {
    const answerIndex = hashString(key) % (sorted.length - 1) + 1;
    sorted.splice(0, 1);
    sorted.splice(answerIndex, 0, answerValue);
  }
  return sorted;
}

function identifierTokens(line: string, denyTokens: Set<string> = new Set()): string[] {
  return [...line.matchAll(/[A-Za-z_$][A-Za-z0-9_$]{2,}/g)]
    .map((match) => match[0])
    .filter((token, index, tokens) => tokens.indexOf(token) === index)
    .filter((token) => !denyTokens.has(token.toLowerCase()))
    .filter((token) => !isUnsafeToken(token));
}

function allSnippetTokens(snippets: SourceSnippet[], denyTokens: Set<string>): string[] {
  const tokens = snippets.flatMap((snippet) => snippet.content.split(/\r?\n/).flatMap((line) => identifierTokens(line, new Set([...denyTokens, ...linePathDenyTokens(line)]))));
  return [...new Set(tokens)].sort((a, b) => a.localeCompare(b));
}

function clozeQuestions(input: SelfCheckInput): SelfCheckQuestion[] {
  const codeFiles = new Map(input.files
    .filter((file) => CODE_LANGUAGES.has(file.language) && !file.isGenerated && !file.isBinary && !file.isDependency && !file.isConfig)
    .map((file) => [file.path, file] as const));
  const codeSnippets = input.sourceSnippets.filter((snippet) => codeFiles.has(snippet.path));
  const denyTokens = contextualDenyTokens(input);
  const allTokens = allSnippetTokens(codeSnippets, denyTokens);
  const questions: SelfCheckQuestion[] = [];
  for (const snippet of codeSnippets) {
    const sameSnippetTokens = allSnippetTokens([snippet], denyTokens);
    const lines = snippet.content.split(/\r?\n/);
    for (const [index, line] of lines.entries()) {
      const lineDenyTokens = new Set([...denyTokens, ...linePathDenyTokens(line)]);
      const tokens = identifierTokens(line, lineDenyTokens);
      const token = tokens.find((item) => !/^(export|return|function|const|let|var)$/.test(item));
      const safe = token ? safeAnswer(token) : undefined;
      if (!token || !safe) continue;
      const lineNo = snippet.startLine + index;
      const id = `selfcheck:cloze:${snippet.path}:${lineNo}:${token}`;
      const distractors = [...sameSnippetTokens, ...allTokens].filter((item) => item !== token);
      const choices = stableChoices(token, distractors, id);
      questions.push({
        id,
        kind: choices ? 'multiple-choice' : 'cloze',
        prompt: `Fill the blank in ${snippet.path}:${lineNo}: ${blankIdentifier(line, token)}`,
        answer: safe,
        choices,
        difficulty: 'medium',
        evidence: [pointer('snippet', `snippet:${snippet.path}:${snippet.startLine}-${snippet.endLine}`, snippet.path, snippet.reason, snippet.startLine, snippet.endLine)],
        ...snippetBase('cloze.identifier-from-redacted-snippet'),
        grading: { mode: 'exact' },
        tags: ['snippet', 'comprehension'],
      });
      break;
    }
  }
  return questions.slice(0, 3);
}

function dedupeQuestions(questions: SelfCheckQuestion[]): SelfCheckQuestion[] {
  const seen = new Set<string>();
  return questions.filter((question) => {
    if (seen.has(question.id)) return false;
    seen.add(question.id);
    return true;
  });
}

function stableSortQuestions(questions: SelfCheckQuestion[]): SelfCheckQuestion[] {
  const kindOrder = ['review-order', 'concept', 'impact', 'repo-tip', 'multiple-choice', 'cloze', 'explain-purpose'];
  return [...questions].sort((a, b) => kindOrder.indexOf(a.kind) - kindOrder.indexOf(b.kind) || a.id.localeCompare(b.id));
}

export function generateSelfCheck(input: SelfCheckInput): SelfCheckQuestion[] {
  const defaultSafe = [
    ...reviewOrderQuestion(input),
    ...missingTestQuestion(input),
    ...impactQuestion(input),
    ...repoTipQuestion(input),
  ];
  const snippetDerived = input.sourceSnippets.length > 0 ? clozeQuestions(input) : [];
  return stableSortQuestions(dedupeQuestions([...defaultSafe, ...snippetDerived])).slice(0, 7);
}

