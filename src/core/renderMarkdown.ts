import type { ChangeContext, ChangedFile, RiskHotspot } from './types.js';

function flags(file: ChangedFile): string {
  const values = [
    file.isTest ? 'test' : undefined,
    file.isConfig ? 'config' : undefined,
    file.isDependency ? 'dependency' : undefined,
    file.isGenerated ? 'generated' : undefined,
    file.isBinary ? 'binary' : undefined,
  ].filter(Boolean);
  return values.length ? values.join(', ') : 'source';
}

function reviewReason(file: ChangedFile): string {
  if (file.isDependency) return 'dependency changes can affect install/runtime behavior';
  if (file.isConfig) return 'configuration changes can alter environments or deployment behavior';
  if (file.language === 'markdown') return 'documentation/supporting context changed';
  if (!file.isTest && file.status !== 'deleted') return 'production code changed; verify behavior and tests';
  if (file.status === 'deleted') return 'deleted files may remove expected behavior or coverage';
  return 'test/supporting change; verify it matches the intended behavior';
}

function renderRiskLevel(level: RiskHotspot['level']): string {
  return level[0].toUpperCase() + level.slice(1);
}

function escapeTableCell(value: string): string {
  return value.replaceAll('|', '\\|').replace(/\s+/g, ' ').trim();
}

function fenceFor(content: string): string {
  return content.includes('```') ? '````' : '```';
}

function renderRiskLabel(risk: RiskHotspot): string {
  return `${renderRiskLevel(risk.level)} / ${risk.confidence ?? 'medium'} confidence`;
}

function fileReviewRank(file: ChangedFile, context: ChangeContext): number {
  const matching = context.riskHotspots.find((risk) => risk.evidence === file.path);
  if (matching?.level === 'high') return 0;
  if (file.isDependency || file.isConfig) return 1;
  if (matching?.level === 'medium') return 2;
  if (file.status === 'deleted') return 3;
  return 4;
}

function evidenceLabel(value: { path?: string; label?: string; startLine?: number; endLine?: number }): string {
  const lineRange = value.startLine ? `:${value.startLine}${value.endLine && value.endLine !== value.startLine ? `-${value.endLine}` : ''}` : '';
  return [value.path ? `${value.path}${lineRange}` : undefined, value.label].filter(Boolean).join(' — ');
}

export function renderMarkdownPacket(context: ChangeContext): string {
  const selfCheck = context.selfCheck ?? [];
  const repoTips = context.repoTips ?? [];
  const lines: string[] = [];
  lines.push('# Change Understanding Packet');
  lines.push('');
  lines.push('## 1. Executive summary');
  lines.push(`Analyzed ${context.totals.files} changed file(s) with ${context.totals.additions} addition(s) and ${context.totals.deletions} deletion(s).`);
  lines.push(`Mode: ${context.mode}${context.baseRef ? ` from ${context.baseRef} to ${context.headRef}` : ''}.`);
  lines.push('This deterministic packet is grounded in Git diff metadata only; deeper semantic analysis is not enabled yet.');
  lines.push('');
  lines.push('## 2. What changed');
  for (const file of context.files) {
    const oldPath = file.oldPath ? ` (from ${file.oldPath})` : '';
    lines.push(`- ${file.path}${oldPath}: ${file.status}, ${file.additions}+/${file.deletions}-, ${file.language}, ${flags(file)}.`);
  }
  if (context.sourceSnippets.length > 0) {
    lines.push('');
    lines.push('Bounded changed snippets:');
    const hasSnippetSelfCheck = selfCheck.some((question) => question.privacy.requiresSnippetsOptIn);
    if (hasSnippetSelfCheck) {
      lines.push('- Snippet bodies are hidden in this Markdown packet because source-derived self-check questions use them; inspect the source or JSON after attempting the questions.');
      for (const snippet of context.sourceSnippets.slice(0, 5)) {
        lines.push(`- ${snippet.path}:${snippet.startLine}-${snippet.endLine} (${snippet.reason})`);
      }
    } else {
      for (const snippet of context.sourceSnippets.slice(0, 5)) {
        const fence = fenceFor(snippet.content);
        lines.push(`- ${snippet.path}:${snippet.startLine}-${snippet.endLine} (${snippet.reason})`);
        lines.push(fence);
        lines.push(snippet.content);
        lines.push(fence);
      }
    }
    if (context.sourceSnippets.length > 5) {
      lines.push(`- ${context.sourceSnippets.length - 5} additional snippet(s) omitted.`);
    }
  }
  lines.push('');
  lines.push('## 3. Risk hotspots');
  lines.push('| Level / confidence | Evidence | Why it matters | Suggested check |');
  lines.push('|---|---|---|---|');
  const hotspots = context.riskHotspots;
  if (hotspots.length === 0) {
    lines.push('| Low/Unknown | No deterministic hotspot rule fired | Only basic diff rules have run | Inspect changed source and run relevant tests |');
  } else {
    const shown = hotspots.slice(0, 8);
    for (const risk of shown) {
      lines.push(`| ${renderRiskLabel(risk)} | ${escapeTableCell(`${risk.evidence} (${risk.category})`)} | ${escapeTableCell(risk.why)} | ${escapeTableCell(risk.suggestedCheck)} |`);
    }
    if (hotspots.length > shown.length) {
      lines.push(`| More | ${hotspots.length - shown.length} additional hotspot(s) omitted | Compact packet limit | Inspect JSON output for full detail |`);
    }
  }
  lines.push('');
  lines.push('## 4. Blast-radius hints');
  if (context.blastRadiusHints.length === 0) {
    lines.push('- No deterministic import/reference hints found.');
  } else {
    const shown = context.blastRadiusHints.slice(0, 8);
    for (const hint of shown) {
      const related = hint.relatedPaths.join(', ');
      lines.push(`- ${hint.sourcePath} may affect ${related}. ${hint.reason} ${hint.suggestedCheck}`);
    }
    if (context.blastRadiusHints.length > shown.length) {
      lines.push(`- ${context.blastRadiusHints.length - shown.length} additional blast-radius hint(s) omitted.`);
    }
  }
  lines.push('');
  lines.push('## 5. Nearby repo context');
  if (context.repoContext.length === 0) {
    lines.push('- No nearby tracked files or tests found for changed files.');
  } else {
    for (const summary of context.repoContext.slice(0, 8)) {
      const tests = summary.nearestTests.length ? ` tests: ${summary.nearestTests.join(', ')}` : '';
      const siblings = summary.siblingFiles.length ? ` siblings: ${summary.siblingFiles.join(', ')}` : '';
      lines.push(`- ${summary.path}.${tests}${siblings}`);
    }
    if (context.repoContext.length > 8) {
      lines.push(`- ${context.repoContext.length - 8} additional repo-context entries omitted.`);
    }
  }
  lines.push('');
  lines.push('## 6. Review path');
  const reviewFiles = [...context.files].sort((a, b) => fileReviewRank(a, context) - fileReviewRank(b, context) || a.path.localeCompare(b.path));
  reviewFiles.slice(0, 8).forEach((file, index) => {
    lines.push(`${index + 1}. Inspect ${file.path} because ${reviewReason(file)}.`);
  });
  if (context.files.length > 8) {
    lines.push(`- ${context.files.length - 8} additional changed file(s) omitted from this compact review path; inspect the full changed-file list above.`);
  }
  lines.push('');
  lines.push('## 7. Repo tips');
  if (repoTips.length === 0) {
    lines.push('- No evidence-backed repo tips generated for this change.');
  } else {
    for (const tip of repoTips.slice(0, 6)) {
      lines.push(`- ${tip.message} Evidence: ${evidenceLabel(tip.evidence)}.`);
    }
    if (repoTips.length > 6) {
      lines.push(`- ${repoTips.length - 6} additional repo tip(s) omitted.`);
    }
  }
  lines.push('');
  lines.push('## 8. Learning self-check');
  if (selfCheck.length === 0) {
    lines.push('- No structured self-check questions generated for this change.');
  } else {
    for (const [index, question] of selfCheck.slice(0, 7).entries()) {
      lines.push(`${index + 1}. [${question.difficulty}] ${question.prompt}`);
      if (question.choices?.length) {
        lines.push(`   Choices: ${question.choices.join(' | ')}`);
      }
      lines.push(`   Evidence: ${question.evidence.map(evidenceLabel).join('; ')}.`);
    }
  }
  lines.push('');
  lines.push('## 9. Self-check answer key');
  if (selfCheck.length === 0) {
    lines.push('- No answers generated.');
  } else {
    for (const [index, question] of selfCheck.slice(0, 7).entries()) {
      const acceptable = question.answer.acceptable.length ? ` Also acceptable: ${question.answer.acceptable.join(', ')}.` : '';
      lines.push(`${index + 1}. ${question.answer.value}.${acceptable}`);
    }
  }
  lines.push('');
  lines.push('## 10. What I am uncertain about');
  lines.push('- No AST, call graph, or runtime test result has been incorporated yet.');
  lines.push('- Risk levels are transparent heuristics, not a safety proof.');
  lines.push('');
  lines.push('## 11. Suggested next actions');
  lines.push('- Try the self-check questions before reading the answer key.');
  lines.push('- Review the ordered files above.');
  lines.push('- Run targeted tests for changed production code.');
  lines.push('- Add missing tests when production code changed without nearby test changes.');
  return `${lines.join('\n')}\n`;
}
