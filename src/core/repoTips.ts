import type { BlastRadiusHint, ChangedFile, EvidencePointer, RepoContextSummary, RepoTip } from './types.js';

type RepoTipInput = {
  files: ChangedFile[];
  blastRadiusHints: BlastRadiusHint[];
  repoContext: RepoContextSummary[];
};

function fileEvidence(path: string, label?: string): EvidencePointer {
  return { kind: 'file', id: `file:${path}`, path, label };
}

function contextEvidence(summary: RepoContextSummary, label?: string): EvidencePointer {
  return { kind: 'repo-context', id: `repo-context:${summary.path}`, path: summary.path, label };
}

function blastEvidence(hint: BlastRadiusHint): EvidencePointer {
  return { kind: 'blast-radius-hint', id: `blast-radius:${hint.sourcePath}`, path: hint.sourcePath, label: hint.relatedPaths.join(', ') };
}

function dedupeTips(tips: RepoTip[]): RepoTip[] {
  const seen = new Set<string>();
  return tips.filter((tip) => {
    if (seen.has(tip.id)) return false;
    seen.add(tip.id);
    return true;
  });
}

export function generateRepoTips(input: RepoTipInput): RepoTip[] {
  const tips: RepoTip[] = [];

  for (const file of input.files) {
    if (file.isDependency) {
      tips.push({
        id: `tip:dependency:${file.path}`,
        category: 'dependency-change',
        message: `${file.path} changes dependencies; inspect the matching lockfile and run install/build/test checks.`,
        evidence: fileEvidence(file.path, 'dependency file'),
        defaultSafe: true,
      });
    }
  }

  for (const file of input.files) {
    if (file.isConfig) {
      tips.push({
        id: `tip:config:${file.path}`,
        category: 'config-change',
        message: `${file.path} is configuration; verify environment, build, or deployment assumptions before trusting the change.`,
        evidence: fileEvidence(file.path, 'configuration file'),
        defaultSafe: true,
      });
    }
  }

  for (const summary of input.repoContext) {
    if (summary.nearestTests.length > 0) {
      tips.push({
        id: `tip:nearby-test:${summary.path}`,
        category: 'nearby-test',
        message: `${summary.path} has nearby test coverage: run ${summary.nearestTests.slice(0, 3).join(', ')} first.`,
        evidence: contextEvidence(summary, 'nearby tests'),
        defaultSafe: true,
      });
    }
  }

  const contextPaths = new Set(input.repoContext.map((summary) => summary.path));
  for (const file of input.files) {
    const needsNearbyTest = !file.isTest && !file.isConfig && !file.isDependency && !file.isGenerated && !file.isBinary && file.status !== 'deleted';
    if (needsNearbyTest && !contextPaths.has(file.path)) {
      tips.push({
        id: `tip:missing-test:${file.path}`,
        category: 'missing-test',
        message: `${file.path} changed without nearby tracked tests in the current repo context; identify the focused test before merging.`,
        evidence: fileEvidence(file.path, 'production change without nearby test context'),
        defaultSafe: true,
      });
    }
  }

  for (const hint of input.blastRadiusHints) {
    tips.push({
      id: `tip:blast:${hint.sourcePath}`,
      category: 'blast-radius',
      message: `${hint.sourcePath} may affect ${hint.relatedPaths.slice(0, 3).join(', ')}; use this as a review-focus hint, not proof.`,
      evidence: blastEvidence(hint),
      defaultSafe: true,
    });
  }

  return dedupeTips(tips).slice(0, 8);
}

