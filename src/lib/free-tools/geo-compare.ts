import type { AiSearchAudit, AuditFactor, AuditIssue } from '@/lib/ai-search/auditor';

export interface GeoComparisonFactor {
  name: string;
  scoreA: number;
  scoreB: number;
  delta: number;
  winner: 'A' | 'B' | 'tie';
  evidenceA: string[];
  evidenceB: string[];
}

export interface GeoComparisonResult {
  overall: GeoComparisonFactor[];
  scoreAverages: { a: number; b: number };
  strongestPage: 'A' | 'B' | 'tie';
  factorLeaders: { category: string; leader: 'A' | 'B' | 'tie' }[];
  differentiators: Array<{
    area: string;
    title: string;
    severity: AuditIssue['severity'];
    page: 'A' | 'B';
    fix: string;
  }>;
  summary: string[];
}

function compareValue(a: number, b: number): GeoComparisonFactor['winner'] {
  if (a > b) return 'A';
  if (b > a) return 'B';
  return 'tie';
}

function toFactors(
  category: string,
  a: AuditFactor[],
  b: AuditFactor[],
): GeoComparisonFactor[] {
  const names = Array.from(new Set([...a.map((item) => item.name), ...b.map((item) => item.name)]));
  return names.map((name) => {
    const itemA = a.find((item) => item.name === name);
    const itemB = b.find((item) => item.name === name);
    const scoreA = itemA?.score ?? 0;
    const scoreB = itemB?.score ?? 0;
    return {
      name: category + ' · ' + name,
      scoreA,
      scoreB,
      delta: scoreA - scoreB,
      winner: compareValue(scoreA, scoreB),
      evidenceA: itemA?.evidence ?? ['No comparable signal was observed.'],
      evidenceB: itemB?.evidence ?? ['No comparable signal was observed.'],
    };
  });
}

function issuesByPriority(audit: AiSearchAudit, page: 'A' | 'B') {
  const priority: Record<AuditIssue['severity'], number> = {
    critical: 5,
    high: 4,
    medium: 3,
    low: 2,
    info: 1,
  };
  return audit.issues
    .slice()
    .sort((a, b) => priority[b.severity] - priority[a.severity])
    .slice(0, 4)
    .map((issue) => ({
      area: issue.area,
      title: issue.title,
      severity: issue.severity,
      page,
      fix: issue.fix,
    }));
}

export function compareGeoAudits(a: AiSearchAudit, b: AiSearchAudit): GeoComparisonResult {
  const overall = [
    {
      name: 'Technical health',
      scoreA: a.scores.technicalHealth,
      scoreB: b.scores.technicalHealth,
      delta: a.scores.technicalHealth - b.scores.technicalHealth,
      winner: compareValue(a.scores.technicalHealth, b.scores.technicalHealth),
      evidenceA: [a.scores.technicalHealth + '/100'],
      evidenceB: [b.scores.technicalHealth + '/100'],
    },
    {
      name: 'AI-search readiness',
      scoreA: a.scores.aiSearchReadiness,
      scoreB: b.scores.aiSearchReadiness,
      delta: a.scores.aiSearchReadiness - b.scores.aiSearchReadiness,
      winner: compareValue(a.scores.aiSearchReadiness, b.scores.aiSearchReadiness),
      evidenceA: [a.scores.aiSearchReadiness + '/100'],
      evidenceB: [b.scores.aiSearchReadiness + '/100'],
    },
    {
      name: 'Citation readiness',
      scoreA: a.scores.citationReadiness,
      scoreB: b.scores.citationReadiness,
      delta: a.scores.citationReadiness - b.scores.citationReadiness,
      winner: compareValue(a.scores.citationReadiness, b.scores.citationReadiness),
      evidenceA: [a.scores.citationReadiness + '/100'],
      evidenceB: [b.scores.citationReadiness + '/100'],
    },
  ];

  const technical = toFactors('Technical', a.factors.technical, b.factors.technical);
  const aiSearch = toFactors('AI search', a.factors.aiSearch, b.factors.aiSearch);
  const citation = toFactors('Citation', a.factors.citation, b.factors.citation);

  const weightedA =
    (a.scores.technicalHealth * 0.25) +
    (a.scores.aiSearchReadiness * 0.45) +
    (a.scores.citationReadiness * 0.30);
  const weightedB =
    (b.scores.technicalHealth * 0.25) +
    (b.scores.aiSearchReadiness * 0.45) +
    (b.scores.citationReadiness * 0.30);

  const strongestPage = compareValue(weightedA, weightedB);
  const factorLeaders = [
    { category: 'Technical', leader: compareValue(a.scores.technicalHealth, b.scores.technicalHealth) },
    { category: 'AI search', leader: compareValue(a.scores.aiSearchReadiness, b.scores.aiSearchReadiness) },
    { category: 'Citation', leader: compareValue(a.scores.citationReadiness, b.scores.citationReadiness) },
  ];

  const differentiators = [
    ...issuesByPriority(a, 'A'),
    ...issuesByPriority(b, 'B'),
  ].sort((x, y) => {
    const weight: Record<AuditIssue['severity'], number> = { critical: 5, high: 4, medium: 3, low: 2, info: 1 };
    return weight[y.severity] - weight[x.severity];
  }).slice(0, 6);

  const summary = [
    strongestPage === 'tie'
      ? 'Both pages have the same weighted BlogPilot readiness score.'
      : 'Page ' + strongestPage + ' has the stronger weighted BlogPilot readiness profile.',
    Math.abs(a.scores.aiSearchReadiness - b.scores.aiSearchReadiness) === 0
      ? 'AI-search readiness is tied.'
      : 'AI-search readiness differs by ' + Math.abs(a.scores.aiSearchReadiness - b.scores.aiSearchReadiness) + ' points.',
    a.evidence.score === b.evidence.score
      ? 'Evidence scores are tied.'
      : 'Evidence readiness differs by ' + Math.abs(a.evidence.score - b.evidence.score) + ' points.',
    'Use the comparison to prioritize structural and evidence improvements; it does not predict or guarantee third-party rankings or AI citations.',
  ];

  return {
    overall,
    scoreAverages: { a: Math.round(weightedA), b: Math.round(weightedB) },
    strongestPage,
    factorLeaders,
    differentiators,
    summary,
  };
}
