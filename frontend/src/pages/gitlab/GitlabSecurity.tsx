import { useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useGitlabContext } from './GitlabContext.ts';
import '../../styles/gitlab/GitlabSecurity.css';
import type { VulnerabilitySeverity, VulnerabilityStatus, Vulnerability } from '../../services/gitlab.service';

const severityOrder: Record<VulnerabilitySeverity, number> = {
  CRITICAL: 0,
  HIGH: 1,
  MEDIUM: 2,
  LOW: 3,
};

function normalizeText(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const normalized = value.trim();
  if (!normalized || normalized === 'undefined' || normalized === 'null') return null;
  return normalized;
}

export default function GitlabSecurity() {
  const {
    vulnerabilities,
    configMissing,
    canSync,
    syncing,
    canUpdateVulnerability,
    handleUpdateVulnerabilityStatus,
    handleSyncVulnerabilities,
  } = useGitlabContext();

  const [severityFilter, setSeverityFilter] = useState<'ALL' | VulnerabilitySeverity>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | VulnerabilityStatus>('ALL');
  const [selectedVuln, setSelectedVuln] = useState<Vulnerability | null>(null);
  const { projectId } = useParams();

  const filteredVulnerabilities = useMemo(() => {
    const data = vulnerabilities
      .filter((item) => (severityFilter === 'ALL' ? true : item.severity === severityFilter))
      .filter((item) => (statusFilter === 'ALL' ? true : item.status === statusFilter));

    return data.sort((a, b) => {
      const severityDiff = severityOrder[a.severity] - severityOrder[b.severity];
      if (severityDiff !== 0) return severityDiff;
      return new Date(b.detected_at).getTime() - new Date(a.detected_at).getTime();
    });
  }, [vulnerabilities, severityFilter, statusFilter]);

  const selectedLocationFile =
    normalizeText(selectedVuln?.location_file) ||
    normalizeText((selectedVuln as any)?.location?.file);
  const selectedLocationLine =
    selectedVuln?.location_start_line ||
    (typeof (selectedVuln as any)?.location?.line === 'number' ? (selectedVuln as any).location.line : null);
  const selectedReferenceUrl = normalizeText(selectedVuln?.reference_url);

  if (configMissing) return null;

  const formatDateStr = (dateStr: string) => {
    const d = new Date(dateStr);
    return d.toLocaleString('en-US', {
      month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit'
    });
  };

  return (
    <div className="gl-sec-container">
      <div className="gl-page-path">Project Hub / Projects / [ID: {projectId}] / Gitlab / Security</div>

      <div className="gl-sec-header">
        <h3><i className="bi bi-shield-check"></i> Vulnerability Report</h3>
        <div className="gl-pipeline-actions">
          <button
            className="gl-btn gl-btn-primary"
            onClick={() => void handleSyncVulnerabilities()}
            disabled={!canSync || syncing}
            title={canSync ? 'Dong bo vulnerabilities' : 'Ban chua co quyen sync vulnerabilities'}
          >
            {syncing ? 'Syncing...' : 'Sync Vulnerabilities'}
          </button>
        </div>
      </div>

      <div className="gl-sec-filterbar">
        <div className="gl-sec-filter-group">
          <label>Severity</label>
          <select className="gl-sec-select" value={severityFilter} onChange={(e) => setSeverityFilter(e.target.value as 'ALL' | VulnerabilitySeverity)}>
            <option value="ALL">All severities</option>
            <option value="CRITICAL">Critical</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
          </select>
        </div>

        <div className="gl-sec-filter-group">
          <label>Status</label>
          <select className="gl-sec-select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as 'ALL' | VulnerabilityStatus)}>
            <option value="ALL">All statuses</option>
            <option value="OPEN">Open</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="FIXED">Fixed</option>
            <option value="VERIFIED">Verified</option>
          </select>
        </div>
      </div>

      <div className="gl-sec-list">
        <div className="gl-sec-table-header">
          <div>Vulnerability</div>
          <div>Severity</div>
          <div>Status</div>
          <div>Detected</div>
        </div>

        {filteredVulnerabilities.map((item) => (
          <div key={item.id} className="gl-sec-item gl-sec-item-clickable" onClick={() => setSelectedVuln(item)}>
            <div className="gl-sec-issue">
              <div className="gl-sec-issue-title">{item.short_title || item.title}</div>
              <div className="gl-sec-issue-desc">{item.risk_summary || item.description || 'Security risk can impact quality and safety.'}</div>
            </div>

            <div><span className={`gl-sev-badge sev-${item.severity.toLowerCase()}`}>{item.severity}</span></div>

            <div onClick={(e) => e.stopPropagation()}>
              <select
                className="gl-sec-select gl-status-select"
                value={item.status}
                onChange={(e) => void handleUpdateVulnerabilityStatus(item.id, e.target.value as VulnerabilityStatus)}
                disabled={!canUpdateVulnerability}
              >
                <option value="OPEN">Open</option>
                <option value="IN_PROGRESS">In Progress</option>
                <option value="FIXED">Fixed</option>
                <option value="VERIFIED">Verified</option>
              </select>
            </div>

            <div className="gl-sec-date">{formatDateStr(item.detected_at)}</div>
          </div>
        ))}

        {filteredVulnerabilities.length === 0 ? (
          <div className="gl-sec-empty-state">
            No vulnerabilities found.
          </div>
        ) : null}
      </div>

      {selectedVuln ? (
        <div className="gl-sec-modal-overlay" onClick={() => setSelectedVuln(null)}>
          <div className="gl-sec-modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="gl-sec-modal-header">
              <h4>{selectedVuln.title}</h4>
              <button className="gl-sec-modal-close" onClick={() => setSelectedVuln(null)}>&times;</button>
            </div>
            <div className="gl-sec-modal-body">
              <div className="gl-sec-modal-badges">
                <span className={`gl-sev-badge sev-${selectedVuln.severity.toLowerCase()}`}>{selectedVuln.severity}</span>
                <span className="gl-sec-badge-status">{selectedVuln.status}</span>
              </div>

              <div className="gl-sec-modal-section">
                <h5 className="gl-sec-modal-section-title">
                  <i className="bi bi-info-circle"></i> Description
                </h5>
                <p className="gl-sec-modal-text">
                  {selectedVuln.description || 'No description provided.'}
                </p>
              </div>

              {selectedLocationFile && (
                <div className="gl-sec-modal-section">
                  <h5 className="gl-sec-modal-section-title">
                    <i className="bi bi-geo-alt"></i> Location
                  </h5>
                  <div className="gl-sec-location-box">
                    <span>{selectedLocationFile}</span>
                    {selectedLocationLine && (
                      <span className="gl-sec-location-line">
                        Line {selectedLocationLine}
                      </span>
                    )}
                  </div>
                </div>
              )}

              {(selectedReferenceUrl || selectedVuln.cve) && (
                <div className="gl-sec-modal-section">
                  <h5 className="gl-sec-modal-section-title">
                    <i className="bi bi-box-arrow-up-right"></i> Reference
                  </h5>
                  {selectedReferenceUrl ? (
                    <a href={selectedReferenceUrl} target="_blank" rel="noreferrer" className="gl-sec-reference-link">
                      {selectedReferenceUrl}
                    </a>
                  ) : null}
                  {selectedVuln.cve ? (
                    <a href={`https://nvd.nist.gov/vuln/detail/${selectedVuln.cve}`} target="_blank" rel="noreferrer" className="gl-sec-reference-link">
                      {selectedVuln.cve}
                    </a>
                  ) : null}
                </div>
              )}
            </div>
            <div className="gl-sec-modal-footer">
              <button onClick={() => setSelectedVuln(null)} className="gl-sec-modal-close-btn">
                Close
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
