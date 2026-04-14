import { useMemo, useState } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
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

const DUE_SOON_DAYS = 2;
const statusSequence: VulnerabilityStatus[] = ['OPEN', 'ACKNOWLEDGED', 'IN_PROGRESS', 'FIXED', 'VERIFIED'];

function getDueRisk(dueDate?: string | null): 'none' | 'soon' | 'overdue' {
  if (!dueDate) return 'none';
  const due = new Date(dueDate);
  if (Number.isNaN(due.getTime())) return 'none';

  const now = new Date();
  const dueStart = new Date(due.getFullYear(), due.getMonth(), due.getDate());
  const nowStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.floor((dueStart.getTime() - nowStart.getTime()) / (1000 * 60 * 60 * 24));

  if (diffDays < 0) return 'overdue';
  if (diffDays <= DUE_SOON_DAYS) return 'soon';
  return 'none';
}

export default function GitlabSecurity() {
  const {
    vulnerabilities,
    projectMembers,
    configMissing,
    canSync,
    syncing,
    canUpdateVulnerability,
    canReviewVulnerability,
    canManageVulnerabilityPlanning,
    handleUpdateVulnerability,
    handleSyncVulnerabilities,
  } = useGitlabContext();

  const [searchParams] = useSearchParams();
  const severityQuery = (searchParams.get('severity') ?? '').toUpperCase();
  const statusQuery = (searchParams.get('status') ?? '').toUpperCase();
  const assigneeIdParam = searchParams.get('assigneeId');
  const assigneeNameQuery = searchParams.get('assigneeName') ?? '';
  const parsedAssigneeId = assigneeIdParam ? Number(assigneeIdParam) : NaN;
  const initialAssigneeId = Number.isFinite(parsedAssigneeId) && parsedAssigneeId > 0 ? parsedAssigneeId : null;

  const initialSeverityFilter: 'ALL' | VulnerabilitySeverity | 'CRITICAL_HIGH' =
    severityQuery === 'CRITICAL' || severityQuery === 'HIGH' || severityQuery === 'MEDIUM' || severityQuery === 'LOW' || severityQuery === 'CRITICAL_HIGH'
      ? (severityQuery as 'ALL' | VulnerabilitySeverity | 'CRITICAL_HIGH')
      : 'ALL';

  const initialStatusFilter: 'ALL' | VulnerabilityStatus =
    statusQuery === 'OPEN' ||
    statusQuery === 'ACKNOWLEDGED' ||
    statusQuery === 'IN_PROGRESS' ||
    statusQuery === 'FIXED' ||
    statusQuery === 'VERIFIED'
      ? (statusQuery as VulnerabilityStatus)
      : 'ALL';

  const [severityFilter, setSeverityFilter] = useState<'ALL' | VulnerabilitySeverity | 'CRITICAL_HIGH'>(initialSeverityFilter);
  const [statusFilter, setStatusFilter] = useState<'ALL' | VulnerabilityStatus>(initialStatusFilter);
  const [selectedVuln, setSelectedVuln] = useState<Vulnerability | null>(null);
  const [rejectDraft, setRejectDraft] = useState<{ vulnerability: Vulnerability; reason: string } | null>(null);
  const [evidenceDrafts, setEvidenceDrafts] = useState<Record<number, { fix?: string; verify?: string }>>({});
  const { projectId } = useParams();
  const navigate = useNavigate();

  const filteredVulnerabilities = useMemo(() => {
    const data = vulnerabilities
      .filter((item) => {
        if (severityFilter === 'ALL') return true;
        if (severityFilter === 'CRITICAL_HIGH') return item.severity === 'CRITICAL' || item.severity === 'HIGH';
        return item.severity === severityFilter;
      })
      .filter((item) => (statusFilter === 'ALL' ? true : item.status === statusFilter))
      .filter((item) => (initialAssigneeId === null ? true : (item.assigned_to ?? null) === initialAssigneeId));

    return data.sort((a, b) => {
      const severityDiff = severityOrder[a.severity] - severityOrder[b.severity];
      if (severityDiff !== 0) return severityDiff;
      return new Date(b.detected_at).getTime() - new Date(a.detected_at).getTime();
    });
  }, [vulnerabilities, severityFilter, statusFilter, initialAssigneeId]);

  const dueRiskSummary = useMemo(() => {
    return vulnerabilities.reduce(
      (acc, item) => {
        if (item.status === 'FIXED' || item.status === 'VERIFIED') return acc;
        const risk = getDueRisk(item.due_date);
        if (risk === 'overdue') acc.overdue += 1;
        if (risk === 'soon') acc.soon += 1;
        return acc;
      },
      { overdue: 0, soon: 0 },
    );
  }, [vulnerabilities]);

  const selectedLocationFile =
    normalizeText(selectedVuln?.location_file) ||
    normalizeText((selectedVuln as any)?.location?.file);
  const selectedLocationLine =
    selectedVuln?.location_start_line ||
    (typeof (selectedVuln as any)?.location?.line === 'number' ? (selectedVuln as any).location.line : null);
  const selectedReferenceUrl = normalizeText(selectedVuln?.reference_url);

  const getMemberLabel = (member: (typeof projectMembers)[number]) => {
    const fallback = member.userId ? `User #${member.userId}` : `Member #${member.id}`;
    return member.user?.full_name || member.userName || member.email || member.user?.email || fallback;
  };

  const formatDueDateInput = (value?: string | null) => {
    if (!value) return '';
    return value.slice(0, 10);
  };

  const getEvidenceDraftValue = (vulnId: number, type: 'fix' | 'verify', fallback?: string | null) => {
    const draft = evidenceDrafts[vulnId]?.[type];
    if (draft !== undefined) return draft;
    return fallback ?? '';
  };

  const openRejectDraft = (vulnerability: Vulnerability) => {
    setRejectDraft({
      vulnerability,
      reason: vulnerability.review_note ?? '',
    });
  };

  const submitRejectDraft = async () => {
    if (!rejectDraft) return;

    const reason = rejectDraft.reason.trim();
    if (!reason) {
      toast.error('Can nhap ly do reject.');
      return;
    }

    const saved = await handleUpdateVulnerability(rejectDraft.vulnerability.id, {
      status: 'IN_PROGRESS',
      review_action: 'reject',
      review_note: reason,
    });

    if (saved) {
      setRejectDraft(null);
    }
  };

  const setEvidenceDraftValue = (vulnId: number, type: 'fix' | 'verify', value: string) => {
    setEvidenceDrafts((prev) => ({
      ...prev,
      [vulnId]: {
        ...(prev[vulnId] ?? {}),
        [type]: value,
      },
    }));
  };

  const persistEvidence = async (vulnId: number, type: 'fix' | 'verify') => {
    const draft = evidenceDrafts[vulnId]?.[type];
    if (draft === undefined) return;
    const saved = await handleUpdateVulnerability(vulnId, {
      [type === 'fix' ? 'fix_evidence_url' : 'verify_evidence_url']: draft.trim() || null,
    });

    if (!saved) {
      const serverValue = vulnerabilities.find((v) => v.id === vulnId)?.[type === 'fix' ? 'fix_evidence_url' : 'verify_evidence_url'];
      setEvidenceDraftValue(vulnId, type, serverValue ?? '');
    }
  };

  // Helper: Khi ở FIXED/VERIFIED, thêm evidence URLs vào payload
  const addEvidenceIfFixed = (vulnId: number, payload: any) => {
    const vuln = vulnerabilities.find((v) => v.id === vulnId);
    if (!vuln) return payload;

    const isFixed = vuln.status === 'FIXED' || vuln.status === 'VERIFIED';
    if (!isFixed) return payload;

    const fixEvidenceUrl = getEvidenceDraftValue(vulnId, 'fix', vuln.fix_evidence_url).trim();
    const verifyEvidenceUrl = getEvidenceDraftValue(vulnId, 'verify', vuln.verify_evidence_url).trim();

    return {
      ...payload,
      fix_evidence_url: Object.prototype.hasOwnProperty.call(payload, 'fix_evidence_url')
        ? payload.fix_evidence_url
        : fixEvidenceUrl || null,
      verify_evidence_url: Object.prototype.hasOwnProperty.call(payload, 'verify_evidence_url')
        ? payload.verify_evidence_url
        : verifyEvidenceUrl || null,
    };
  };

  if (configMissing) return null;

  const formatDateStr = (dateStr: string) => {
    const d = new Date(dateStr);
    return d.toLocaleString('en-US', {
      month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit'
    });
  };

  return (
    <div className="gl-sec-container">
      <div className="gl-page-path">
        <span className="gl-breadcrumb-item" onClick={() => navigate('/')}>Project Hub</span>
        <span className="gl-sec-breadcrumb-sep" style={{ margin: '0 6px' }}>/</span>
        <span className="gl-breadcrumb-item" onClick={() => navigate(`/projects/${projectId}`)}>Projects</span>
        <span className="gl-sec-breadcrumb-sep" style={{ margin: '0 6px' }}>/</span>
        <span className="gl-breadcrumb-item" onClick={() => navigate(`/projects/${projectId}/gitlab/overview`)}>Gitlab</span>
        <span className="gl-sec-breadcrumb-sep" style={{ margin: '0 6px' }}>/</span>
        <strong className="text-body gl-breadcrumb-item">Security</strong>
      </div>
      <div className="gl-sec-header">
        <h3><i className="bi bi-shield-check"></i> Vulnerability Report</h3>
        <div className="gl-sec-header-actions">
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
        <div className="gl-sec-filters-left">
          {initialAssigneeId !== null ? (
            <span className="gl-pill-glow" style={{ alignSelf: 'end' }}>
              Assignee: {assigneeNameQuery || `#${initialAssigneeId}`}
            </span>
          ) : null}
          <div className="gl-sec-filter-group">
            <label>Severity</label>
            <select className="gl-sec-select" value={severityFilter} onChange={(e) => setSeverityFilter(e.target.value as 'ALL' | VulnerabilitySeverity | 'CRITICAL_HIGH')}>
              <option value="ALL">All severities</option>
              <option value="CRITICAL_HIGH">Critical + High</option>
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
              <option value="ACKNOWLEDGED">Acknowledged</option>
              <option value="IN_PROGRESS">In Progress</option>
              <option value="FIXED">Fixed</option>
              <option value="VERIFIED">Verified</option>
            </select>
          </div>
        </div>

        <div className="gl-sec-filterbar-actions">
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

      {(dueRiskSummary.overdue > 0 || dueRiskSummary.soon > 0) && (
        <div className="gl-sec-deadline-alert" role="status" aria-live="polite">
          <strong>Deadline warning:</strong>{' '}
          {dueRiskSummary.overdue > 0 ? `${dueRiskSummary.overdue} overdue` : '0 overdue'}
          {' | '}
          {dueRiskSummary.soon > 0 ? `${dueRiskSummary.soon} due soon (<= ${DUE_SOON_DAYS} days)` : `0 due soon (<= ${DUE_SOON_DAYS} days)`}
        </div>
      )}

      <div className="gl-sec-list">
        <div className="gl-sec-table-header">
          <div>Vulnerability</div>
          <div>Severity</div>
          <div>Status / Assignment</div>
          <div>Detected</div>
        </div>

        {filteredVulnerabilities.map((item) => (
          <div key={item.id} className="gl-sec-item gl-sec-item-clickable" onClick={() => setSelectedVuln(item)}>
            <div className="gl-sec-issue">
              <div className="gl-sec-issue-title">{item.short_title || item.title}</div>
              <div className="gl-sec-issue-desc">{item.risk_summary || item.description || 'Security risk can impact quality and safety.'}</div>
              {(() => {
                const dueRisk = getDueRisk(item.due_date);
                if (dueRisk === 'none') return null;
                if (dueRisk === 'overdue') {
                  return <span className="gl-deadline-badge gl-deadline-overdue">Overdue</span>;
                }
                return <span className="gl-deadline-badge gl-deadline-soon">Due soon</span>;
              })()}

              {item.review_note && item.status === 'IN_PROGRESS' ? (
                <div className="gl-sec-review-note">
                  <strong>Review feedback:</strong> {item.review_note}
                </div>
              ) : null}
            </div>

            <div><span className={`gl-sev-badge sev-${item.severity.toLowerCase()}`}>{item.severity}</span></div>

            <div onClick={(e) => e.stopPropagation()}>
              <div className="gl-sec-actions-stack">
                <select
                  className="gl-sec-select gl-status-select"
                  value={item.status}
                  onChange={(e) => {
                    const nextStatus = e.target.value as VulnerabilityStatus;

                    const currentIndex = statusSequence.indexOf(item.status);
                    const nextIndex = statusSequence.indexOf(nextStatus);

                    if (nextIndex !== currentIndex && nextIndex !== currentIndex + 1) {
                      toast.error(`Workflow sai: ${item.status} chi duoc sang ${statusSequence[currentIndex + 1] || 'END'}`);
                      return;
                    }

                    if (
                      item.status === 'OPEN' &&
                      nextStatus === 'ACKNOWLEDGED' &&
                      !formatDueDateInput(item.due_date)
                    ) {
                      toast.error('Can due date truoc khi chuyen tu OPEN sang ACKNOWLEDGED');
                      return;
                    }

                    const fixEvidenceUrl = getEvidenceDraftValue(item.id, 'fix', item.fix_evidence_url).trim();
                    const verifyEvidenceUrl = getEvidenceDraftValue(item.id, 'verify', item.verify_evidence_url).trim();
                    const payload: {
                      status: VulnerabilityStatus;
                      fix_evidence_url?: string | null;
                      verify_evidence_url?: string | null;
                    } = {
                      status: nextStatus,
                    };

                    // Nếu hiện tại hoặc tiếp theo là FIXED/VERIFIED, phải gửi evidence URLs
                    const isCurFixed = item.status === 'FIXED' || item.status === 'VERIFIED';
                    const isNextFixed = nextStatus === 'FIXED' || nextStatus === 'VERIFIED';
                    const isNextVerified = nextStatus === 'VERIFIED';

                    if (isCurFixed || isNextFixed) {
                      payload.fix_evidence_url = fixEvidenceUrl || null;
                    }

                    if (isCurFixed || isNextVerified) {
                      payload.verify_evidence_url = verifyEvidenceUrl || null;
                    }

                    void handleUpdateVulnerability(item.id, payload);
                  }}
                  disabled={!canUpdateVulnerability || !item.assigned_to}
                  title={!item.assigned_to ? 'Owner can set assignee before changing status' : undefined}
                >
                  <option value="OPEN">Open</option>
                  <option value="ACKNOWLEDGED">Acknowledged</option>
                  <option value="IN_PROGRESS">In Progress</option>
                  <option value="FIXED">Fixed</option>
                  <option value="VERIFIED">Verified</option>
                </select>

                <select
                  className="gl-sec-select gl-assignee-select"
                  value={item.assigned_to ?? ''}
                  onChange={(e) => {
                    const value = e.target.value;
                    void handleUpdateVulnerability(
                      item.id,
                      addEvidenceIfFixed(item.id, {
                        assigned_to: value ? Number(value) : null,
                      }),
                    );
                  }}
                  disabled={
                    !canManageVulnerabilityPlanning ||
                    item.status === 'IN_PROGRESS' ||
                    item.status === 'FIXED' ||
                    item.status === 'VERIFIED'
                  }
                  title={
                    item.status === 'IN_PROGRESS' || item.status === 'FIXED' || item.status === 'VERIFIED'
                      ? 'Assignee is locked after IN_PROGRESS'
                      : undefined
                  }
                >
                  <option value="">Unassigned</option>
                  {projectMembers.map((member) => (
                    <option key={member.id} value={member.userId}>
                      {getMemberLabel(member)}
                    </option>
                  ))}
                </select>

                <input
                  type="date"
                  className="gl-sec-select gl-due-date-input"
                  value={formatDueDateInput(item.due_date)}
                  onChange={(e) => {
                    void handleUpdateVulnerability(
                      item.id,
                      addEvidenceIfFixed(item.id, {
                        due_date: e.target.value || null,
                      }),
                    );
                  }}
                  disabled={!canManageVulnerabilityPlanning}
                />

                <div style={{ display: 'flex', gap: '4px', width: '100%' }}>
                  <input
                    type="url"
                    className="gl-sec-select gl-evidence-input"
                    value={getEvidenceDraftValue(item.id, 'fix', item.fix_evidence_url)}
                    placeholder="MR link for FIXED"
                    onChange={(e) => setEvidenceDraftValue(item.id, 'fix', e.target.value)}
                    onBlur={() => void persistEvidence(item.id, 'fix')}
                    disabled={!canUpdateVulnerability}
                    style={{ flex: 1 }}
                  />
                  {item.fix_evidence_url && (
                    <a href={item.fix_evidence_url} target="_blank" rel="noreferrer" className="btn btn-secondary" style={{ padding: '0 8px', display: 'flex', alignItems: 'center' }} title="Visit link">
                      <i className="bi bi-box-arrow-up-right" />
                    </a>
                  )}
                </div>

                <div style={{ display: 'flex', gap: '4px', width: '100%' }}>
                  <input
                    type="url"
                    className="gl-sec-select gl-evidence-input"
                    value={getEvidenceDraftValue(item.id, 'verify', item.verify_evidence_url)}
                    placeholder="Verification link for VERIFIED"
                    onChange={(e) => setEvidenceDraftValue(item.id, 'verify', e.target.value)}
                    onBlur={() => void persistEvidence(item.id, 'verify')}
                    disabled={!canUpdateVulnerability}
                    style={{ flex: 1 }}
                  />
                  {item.verify_evidence_url && (
                    <a href={item.verify_evidence_url} target="_blank" rel="noreferrer" className="btn btn-secondary" style={{ padding: '0 8px', display: 'flex', alignItems: 'center' }} title="Visit link">
                      <i className="bi bi-box-arrow-up-right" />
                    </a>
                  )}
                </div>

                {canReviewVulnerability && item.status === 'FIXED' ? (
                  <button
                    type="button"
                    className="gl-btn gl-btn-danger"
                    onClick={() => openRejectDraft(item)}
                    title="Return this vulnerability to In Progress with review feedback"
                  >
                    Reject evidence
                  </button>
                ) : null}
              </div>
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

              {selectedVuln.review_note ? (
                <div className="gl-sec-modal-section">
                  <h5 className="gl-sec-modal-section-title">
                    <i className="bi bi-chat-left-text"></i> Review feedback
                  </h5>
                  <p className="gl-sec-modal-text">
                    {selectedVuln.review_note}
                  </p>
                  {selectedVuln.reviewed_at ? (
                    <div className="gl-sec-modal-meta">
                      Reviewed at {formatDateStr(selectedVuln.reviewed_at)}
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
            <div className="gl-sec-modal-footer">
              <button onClick={() => setSelectedVuln(null)} className="gl-sec-modal-close-btn">
                Close
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {rejectDraft ? (
        <div className="gl-sec-modal-overlay" onClick={() => setRejectDraft(null)}>
          <div className="gl-sec-modal-content gl-sec-reject-modal" onClick={(e) => e.stopPropagation()}>
            <div className="gl-sec-modal-header">
              <h4>Reject evidence</h4>
              <button className="gl-sec-modal-close" onClick={() => setRejectDraft(null)}>&times;</button>
            </div>
            <div className="gl-sec-modal-body">
              <div className="gl-sec-modal-section">
                <h5 className="gl-sec-modal-section-title">
                  <i className="bi bi-shield-exclamation"></i> Vulnerability
                </h5>
                <p className="gl-sec-modal-text">
                  {rejectDraft.vulnerability.title}
                </p>
              </div>

              <div className="gl-sec-modal-section">
                <h5 className="gl-sec-modal-section-title">
                  <i className="bi bi-link-45deg"></i> MR link
                </h5>
                <p className="gl-sec-modal-text">
                  {rejectDraft.vulnerability.fix_evidence_url || 'No MR link provided.'}
                </p>
              </div>

              <div className="gl-sec-modal-section">
                <h5 className="gl-sec-modal-section-title">
                  <i className="bi bi-chat-left-text"></i> Reason
                </h5>
                <textarea
                  className="gl-sec-textarea"
                  rows={5}
                  value={rejectDraft.reason}
                  onChange={(event) => setRejectDraft((prev) => prev ? { ...prev, reason: event.target.value } : prev)}
                  placeholder="Explain what is wrong with the MR evidence and what needs to be fixed"
                />
              </div>
            </div>
            <div className="gl-sec-modal-footer">
              <button type="button" className="gl-sec-modal-close-btn" onClick={() => setRejectDraft(null)}>
                Cancel
              </button>
              <button type="button" className="gl-btn gl-btn-danger" onClick={() => void submitRejectDraft()}>
                Reject and return to In Progress
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
