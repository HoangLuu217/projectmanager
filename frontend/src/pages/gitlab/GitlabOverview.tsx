import { useMemo } from 'react';
import { useGitlabContext } from './GitlabContext.ts';

export default function GitlabOverview() {
  const { commits, mergeRequests, pipelines, vulnerabilities, configMissing } = useGitlabContext();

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
    <div className="gitlab-kpi-grid">
      <article className="kpi-card"><p>Total Commits</p><strong>{kpis.commits}</strong></article>
      <article className="kpi-card"><p>Open MRs</p><strong>{kpis.openMrs}</strong></article>
      <article className="kpi-card"><p>Pipeline Success</p><strong>{kpis.successRate}%</strong></article>
      <article className="kpi-card"><p>Avg Coverage</p><strong>{kpis.avgCoverage}%</strong></article>
      <article className="kpi-card"><p>Open Vulns</p><strong>{kpis.openVulns}</strong></article>
      <article className="kpi-card danger"><p>Critical Open</p><strong>{kpis.criticalOpen}</strong></article>
    </div>
  );
}
