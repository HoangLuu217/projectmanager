import { Link, useParams } from 'react-router-dom';
import { useMemo } from 'react';
import { useGitlabContext } from './GitlabContext.ts';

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
  const { commits, mergeRequests, pipelines, vulnerabilities, configMissing, projectMetrics } = useGitlabContext();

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

    const fallback = {
      commits: commits.length,
      openMrs: mergeRequests.filter((item) => item.status === 'OPEN').length,
      successRate,
      avgCoverage,
      openVulns: vulnerabilities.filter((item) => item.status === 'OPEN').length,
      criticalOpen: vulnerabilities.filter((item) => item.status === 'OPEN' && item.severity === 'CRITICAL').length,
      hasPipelineData: pipelines.length > 0,
      hasCoverageData: coverageValues.length > 0,
    };

    if (!projectMetrics) {
      return fallback;
    }

    return {
      commits: projectMetrics.code_activity.commits_last_30_days,
      openMrs: projectMetrics.merge_request.open_merge_requests,
      successRate: projectMetrics.pipeline_quality.success_rate,
      avgCoverage: projectMetrics.pipeline_quality.average_coverage,
      openVulns: projectMetrics.security.open_vulnerabilities,
      criticalOpen: projectMetrics.security.critical_or_high_open,
      hasPipelineData: projectMetrics.pipeline_quality.total_pipelines_last_30_days > 0,
      hasCoverageData: projectMetrics.pipeline_quality.total_pipelines_last_30_days > 0,
    };
  }, [commits, mergeRequests, pipelines, vulnerabilities, projectMetrics]);

  const healthInsights = projectMetrics?.health.insights ?? [];
  const sortedMembers = projectMetrics?.member_summary
    ? [...projectMetrics.member_summary].sort((a, b) => (b.latest_weekly_score ?? 0) - (a.latest_weekly_score ?? 0))
    : [];
  const topMembers = sortedMembers.filter((member) => member.latest_weekly_score !== null).slice(0, 3);
  const hasMemberScoreData = Boolean(projectMetrics?.member_summary?.some((member) => member.latest_weekly_score !== null));

  const { projectId } = useParams();

  const cards = [
    { key: 'commits', title: 'Commits (30 ngày)', value: String(kpis.commits), tone: 'good' as KpiTone, note: 'Mức độ hoạt động mã nguồn' },
    { key: 'mrs', title: 'Open MRs', value: String(kpis.openMrs), tone: 'good' as KpiTone, note: 'Hàng chờ review' },
    {
      key: 'pipeline',
      title: 'Pipeline Success',
      value: kpis.hasPipelineData ? `${kpis.successRate}%` : '-',
      tone: kpis.hasPipelineData ? getTone('pipeline', kpis.successRate) : 'warn',
      note: kpis.hasPipelineData ? 'Tỉ lệ pipeline thành công' : 'Chưa có dữ liệu pipeline',
    },
    {
      key: 'coverage',
      title: 'Avg Coverage',
      value: kpis.hasCoverageData ? `${kpis.avgCoverage}%` : '-',
      tone: kpis.hasCoverageData ? getTone('coverage', kpis.avgCoverage) : 'warn',
      note: kpis.hasCoverageData ? 'Độ phủ test trung bình' : 'Pipeline chưa trả coverage',
    },
    {
      key: 'vulns',
      title: 'Open Vulns',
      value: String(kpis.openVulns),
      tone: getTone('vuln', kpis.openVulns),
      note: 'Lỗ hổng chưa xử lý',
    },
    {
      key: 'critical',
      title: 'Critical/High Open',
      value: String(kpis.criticalOpen),
      tone: getTone('critical', kpis.criticalOpen),
      note: 'Rủi ro ưu tiên cao',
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
        {projectId ? (
          <Link to={`/projects/${projectId}/gitlab/members`} className="gitlab-overview-summary-button gitlab-overview-summary-button--secondary">
            Xem chi tiết điểm thành viên
          </Link>
        ) : <div />}
        <div className="gitlab-overview-riskline-right">
          <span className="risk-pill risk-warn">Open MRs: {kpis.openMrs}</span>
          <span className="risk-pill risk-bad">Critical: {kpis.criticalOpen}</span>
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

      {projectMetrics ? (
        <div className="gitlab-overview-details-grid">
          <div className="gitlab-overview-extra-details">
            <h3 className="gitlab-overview-extra-title">Suggestions for action</h3>
            {healthInsights.length > 0 ? (
              <ul>
                {healthInsights.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            ) : (
              <p>Không có gợi ý nào được tạo tự động.</p>
            )}
          </div>

          <div className="gitlab-overview-extra-details">
            <h3 className="gitlab-overview-extra-title">Top thành viên</h3>
            {topMembers.length > 0 ? (
              <div className="gitlab-top-members-list">
                {topMembers.map((member) => (
                  <div key={member.user_id} className="gitlab-top-member-item">
                    <span>{member.full_name ?? member.email ?? 'Unknown'}</span>
                    <strong>{member.latest_weekly_score}%</strong>
                  </div>
                ))}
              </div>
            ) : hasMemberScoreData ? (
              <p>Đang lấy dữ liệu thành viên...</p>
            ) : (
              <p>Chưa có dữ liệu điểm cá nhân cho thành viên.</p>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
