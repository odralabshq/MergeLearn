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

export function renderMarkdownPacket(context: ChangeContext): string {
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
    for (const snippet of context.sourceSnippets.slice(0, 5)) {
      const fence = fenceFor(snippet.content);
      lines.push(`- ${snippet.path}:${snippet.startLine}-${snippet.endLine} (${snippet.reason})`);
      lines.push(fence);
      lines.push(snippet.content);
      lines.push(fence);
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
  lines.push('## 7. Learning self-check');
  lines.push('1. What behavior could change based on the non-test files in this diff?');
  lines.push('   Answer: Start from the files listed above; deterministic semantic inference is not implemented yet.');
  lines.push('2. Which changed file is most likely to affect configuration, dependencies, or runtime setup?');
  lines.push('   Answer: Check any file flagged as config or dependency in the table.');
  lines.push('3. What targeted test or manual check would increase confidence in this change?');
  lines.push('   Answer: Run tests nearest to the changed production files, plus install/build checks for dependency or config changes.');
  lines.push('');
  lines.push('## 8. What I am uncertain about');
  lines.push('- No AST, call graph, or runtime test result has been incorporated yet.');
  lines.push('- Risk levels are transparent heuristics, not a safety proof.');
  lines.push('');
  lines.push('## 9. Suggested next actions');
  lines.push('- Review the ordered files above.');
  lines.push('- Run targeted tests for changed production code.');
  lines.push('- Add missing tests when production code changed without nearby test changes.');
  return `${lines.join('\n')}\n`;
}
