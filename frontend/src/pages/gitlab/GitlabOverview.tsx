import { useMemo } from 'react';
import { useGitlabContext } from './GitlabContext.ts';
import { formatVietnamDateTime } from '../../utils/datetime';

type KpiTone = 'good' | 'warn' | 'bad';

function getTone(label: 'pipeline' | 'coverage' | 'vuln' | 'critical', value: number): KpiTone {
  if (label === 'pipeline') {
    if (value >= 80) return 'good';
    if (value >= 55) return 'warn';
    return 'bad';
  }

  if (label === 'coverage') {
    if (value >= 70) return 'good';
    if (value >= 40) return 'warn';
    return 'bad';
  }

  if (label === 'vuln') {
    if (value === 0) return 'good';
    if (value <= 5) return 'warn';
    return 'bad';
  }

  if (value === 0) return 'good';
  return 'bad';
}

function toneText(tone: KpiTone): string {
  if (tone === 'good') return 'Healthy';
  if (tone === 'warn') return 'Needs attention';
  return 'Critical';
}

export default function GitlabOverview() {
  const { commits, mergeRequests, pipelines, vulnerabilities, configMissing, lastSyncedAt, isDataStale } = useGitlabContext();

  const kpis = useMemo(() => {
    const successPipelines = pipelines.filter((item) => item.status === 'SUCCESS').length;
    const successRate = pipelines.length > 0 ? Math.round((successPipelines / pipelines.length) * 100) : 0;
    const coverageValues = pipelines
      .map((item) => item.coverage)
      .filter((value): value is number => typeof value === 'number' && Number.isFinite(value));
    const avgCoverage =
      coverageValues.length > 0
        ? Math.round((coverageValues.reduce((sum, value) => sum + value, 0) / coverageValues.length) * 10) / 10
        : 0;

    return {
      commits: commits.length,
      openMrs: mergeRequests.filter((item) => item.status === 'OPEN').length,
      successRate,
      avgCoverage,
      openVulns: vulnerabilities.filter((item) => item.status === 'OPEN').length,
      criticalOpen: vulnerabilities.filter((item) => item.status === 'OPEN' && item.severity === 'CRITICAL').length,
    };
  }, [commits, mergeRequests, pipelines, vulnerabilities]);

  const cards = [
    { key: 'commits', title: 'Total Commits', value: String(kpis.commits), tone: 'good' as KpiTone, note: 'Code activity' },
    { key: 'mrs', title: 'Open MRs', value: String(kpis.openMrs), tone: 'good' as KpiTone, note: 'Review queue' },
    {
      key: 'pipeline',
      title: 'Pipeline Success',
      value: `${kpis.successRate}%`,
      tone: getTone('pipeline', kpis.successRate),
      note: 'Recent CI status',
    },
    {
      key: 'coverage',
      title: 'Avg Coverage',
      value: `${kpis.avgCoverage}%`,
      tone: getTone('coverage', kpis.avgCoverage),
      note: 'Test confidence',
    },
    {
      key: 'vulns',
      title: 'Open Vulns',
      value: String(kpis.openVulns),
      tone: getTone('vuln', kpis.openVulns),
      note: 'Pending security fixes',
    },
    {
      key: 'critical',
      title: 'Critical Open',
      value: String(kpis.criticalOpen),
      tone: getTone('critical', kpis.criticalOpen),
      note: 'Highest priority issues',
    },
  ];

  if (configMissing) {
    return (
      <div className="empty-card">
        <h3>Project chua co GitLab config</h3>
        <p>
          Chua the hien thi commits, merge requests, pipelines va vulnerabilities. Vui long cau hinh GitLab cho project truoc khi test dashboard.
        </p>
      </div>
    );
  }

  return (
    <div className="gitlab-overview-wrap">
      <div className="gitlab-overview-topbar">
        <h3>Operational Snapshot</h3>
        <div className="gitlab-overview-topbar-right">
          <div className={`gitlab-overview-sync ${isDataStale ? 'is-stale' : ''}`}>
            {lastSyncedAt ? `Last sync: ${formatVietnamDateTime(lastSyncedAt)}` : 'No sync yet'}
          </div>
          <div className="gitlab-overview-riskline">
            <span className="risk-pill risk-warn">Open MRs: {kpis.openMrs}</span>
            <span className="risk-pill risk-bad">Critical: {kpis.criticalOpen}</span>
          </div>
        </div>
      </div>

      <div className="gitlab-kpi-grid">
        {cards.map((card) => (
          <article key={card.key} className={`kpi-card tone-${card.tone}`}>
            <div className="kpi-card-head">
              <p>{card.title}</p>
              <span className="kpi-dot" />
            </div>
            <strong>{card.value}</strong>
            <div className="kpi-card-foot">
              <span className="kpi-status">{toneText(card.tone)}</span>
              <span className="kpi-note">{card.note}</span>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
