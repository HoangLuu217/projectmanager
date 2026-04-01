import { useEffect, useMemo, useState } from 'react';
	import { useParams, useLocation, useNavigate } from 'react-router-dom';
import { projectService, type Project } from '../services/project.service';
import {
	gitlabService,
	type GitlabChangedFile,
	type GitlabCommit,
	type GitlabMergeRequest,
	type GitlabPipeline,
	type Vulnerability,
	type VulnerabilitySeverity,
	type VulnerabilityStatus,
} from '../services/gitlab.service';

const formatDate = (value?: string | null) => {
	if (!value) return '-';
	const date = new Date(value);
	if (Number.isNaN(date.getTime())) return '-';
	return date.toLocaleString();
};

const severityOrder: Record<VulnerabilitySeverity, number> = {
	CRITICAL: 0,
	HIGH: 1,
	MEDIUM: 2,
	LOW: 3,
};

const renderDiffLines = (diff?: string) => {
	if (!diff) {
		return <span className="diff-line diff-line-neutral">(No diff content)</span>;
	}

	return diff.split('\n').map((line, index) => {
		let className = 'diff-line diff-line-neutral';

		if (line.startsWith('+++') || line.startsWith('---') || line.startsWith('@@')) {
			className = 'diff-line diff-line-meta';
		} else if (line.startsWith('+')) {
			className = 'diff-line diff-line-added';
		} else if (line.startsWith('-')) {
			className = 'diff-line diff-line-removed';
		}

		return (
			<span key={`${index}-${line}`} className={className}>
				{line || ' '}
			</span>
		);
	});
};

export default function GitlabPage() {
	const { projectId: projectIdParam } = useParams();
	const navigate = useNavigate();
	const projectId = Number(projectIdParam);
	const forcedDevProjectId = Number(import.meta.env.VITE_GITLAB_FORCED_PROJECT_ID);

	const [project, setProject] = useState<Project | null>(null);
	const [myPermissions, setMyPermissions] = useState<string[]>([]);
	const [checkingAccess, setCheckingAccess] = useState(true);
	const [accessDeniedMessage, setAccessDeniedMessage] = useState<string | null>(null);

	const [configMissing, setConfigMissing] = useState(false);
	const [loadingData, setLoadingData] = useState(false);
	const [syncing, setSyncing] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [notice, setNotice] = useState<string | null>(null);

	const [commits, setCommits] = useState<GitlabCommit[]>([]);
	const [mergeRequests, setMergeRequests] = useState<GitlabMergeRequest[]>([]);
	const [pipelines, setPipelines] = useState<GitlabPipeline[]>([]);
	const [changedFiles, setChangedFiles] = useState<GitlabChangedFile[]>([]);
	const [vulnerabilities, setVulnerabilities] = useState<Vulnerability[]>([]);
	const [changedFileMode, setChangedFileMode] = useState<'mr' | 'commit'>('mr');
	const [changedFileInput, setChangedFileInput] = useState('');
	const [changedFilesLoading, setChangedFilesLoading] = useState(false);
	const [changedFilesError, setChangedFilesError] = useState<string | null>(null);

	const [severityFilter, setSeverityFilter] = useState<'ALL' | VulnerabilitySeverity>('ALL');
	const [statusFilter, setStatusFilter] = useState<'ALL' | VulnerabilityStatus>('ALL');

	// Test-first mode is OFF by default. Enable explicitly with env:
	// VITE_SKIP_GITLAB_PERMISSION_CHECK=true
	const skipPermissionChecks = import.meta.env.DEV && import.meta.env.VITE_SKIP_GITLAB_PERMISSION_CHECK === 'true';
	const shouldUseForcedProjectId = skipPermissionChecks && Number.isFinite(forcedDevProjectId) && forcedDevProjectId > 0;
	const effectiveProjectId = shouldUseForcedProjectId ? forcedDevProjectId : projectId;

	const canSync = skipPermissionChecks || myPermissions.includes('MANAGE_PERMISSIONS') || myPermissions.includes('MANAGE_MEMBER');
	const canUpdateVulnerability =
		skipPermissionChecks || myPermissions.includes('VIEW_SECURITY') || myPermissions.includes('MANAGE_PERMISSIONS');

	useEffect(() => {
		void initializePage();
	}, [projectId, effectiveProjectId]);

	const initializePage = async () => {
		if (!Number.isFinite(effectiveProjectId)) {
			setCheckingAccess(false);
			setAccessDeniedMessage('ID dự án không hợp lệ. Vui lòng kiểm tra lại đường dẫn.');
			return;
		}

		try {
			setCheckingAccess(true);
			setAccessDeniedMessage(null);
			setError(null);
			setNotice(null);

			const projects = await projectService.getProjects();
			const targetProject = projects.find((item) => item.id === effectiveProjectId) ?? null;
			setProject(targetProject);

			if (!targetProject && skipPermissionChecks) {
				setNotice(
					'Che do test dang bat: tam bo qua check thanh vien de test dashboard',
				);
			}

			try {
				const permissions = await projectService.getMyPermissions(effectiveProjectId);
				setMyPermissions(permissions);
			} catch {
				setMyPermissions([]);
				if (!skipPermissionChecks) {
					setAccessDeniedMessage(
						'Ban khong phai thanh vien cua du an nay, nen khong duoc phep truy cap hoac lay thong tin DevOps/Security.',
					);
					return;
				}
			}

			await loadGitlabData(effectiveProjectId);
		} catch (err: any) {
			const message = err?.response?.data?.error || err?.response?.data?.message || 'Khong the kiem tra quyen truy cap du an.';
			setAccessDeniedMessage(
				`${message} Vui long dang nhap tai khoan dung quyen trong project va thu lai.`,
			);
		} finally {
			setCheckingAccess(false);
		}
	};

	const loadGitlabData = async (targetProjectId: number) => {
		try {
			setLoadingData(true);
			setConfigMissing(false);
			setError(null);

			try {
				await gitlabService.getConfig(targetProjectId);
			} catch (configError: any) {
				const status = configError?.response?.status;
				if (status === 404) {
					setConfigMissing(true);
					setCommits([]);
					setMergeRequests([]);
					setPipelines([]);
					setVulnerabilities([]);
					return;
				}
				throw configError;
			}

			const [commitData, mrData, pipelineData, vulnerabilityData] = await Promise.all([
				gitlabService.getCommits(targetProjectId),
				gitlabService.getMergeRequests(targetProjectId),
				gitlabService.getPipelines(targetProjectId),
				gitlabService.getVulnerabilities(targetProjectId),
			]);

			setCommits(commitData);
			setMergeRequests(mrData);
			setPipelines(pipelineData);
			setVulnerabilities(vulnerabilityData);
		} catch (err: any) {
			const message = err?.response?.data?.message || err?.response?.data?.error || 'Khong the tai du lieu GitLab/Security.';
			setError(message);
		} finally {
			setLoadingData(false);
		}
	};

	const handleSyncAll = async () => {
		if (!Number.isFinite(effectiveProjectId)) return;
		try {
			setSyncing(true);
			setNotice(null);
			const result = await gitlabService.syncAll(effectiveProjectId);
			await loadGitlabData(effectiveProjectId);
			setNotice(result.message || 'Dong bo du lieu GitLab thanh cong.');
		} catch (err: any) {
			const message = err?.response?.data?.message || 'Dong bo du lieu that bai.';
			setNotice(message);
		} finally {
			setSyncing(false);
		}
	};

	const handleSyncVulnerabilities = async () => {
		if (!Number.isFinite(effectiveProjectId)) return;
		try {
			setSyncing(true);
			setNotice(null);
			const result = await gitlabService.syncVulnerabilities(effectiveProjectId);
			await loadGitlabData(effectiveProjectId);
			setNotice(result.message || 'Dong bo vulnerabilities thanh cong.');
		} catch (err: any) {
			const message = err?.response?.data?.message || 'Dong bo vulnerabilities that bai.';
			setNotice(message);
		} finally {
			setSyncing(false);
		}
	};

	const handleUpdateVulnerabilityStatus = async (id: number, status: VulnerabilityStatus) => {
		try {
			await gitlabService.updateVulnerabilityStatus(id, status);
			setVulnerabilities((prev) => prev.map((item) => (item.id === id ? { ...item, status } : item)));
			setNotice(`Da cap nhat trang thai vulnerability #${id} thanh ${status}.`);
		} catch (err: any) {
			const message = err?.response?.data?.message || 'Cap nhat vulnerability that bai.';
			setNotice(message);
		}
	};

	const handleLoadChangedFiles = async () => {
		if (!Number.isFinite(effectiveProjectId)) {
			return;
		}

		const trimmed = changedFileInput.trim();
		if (!trimmed) {
			setChangedFilesError(changedFileMode === 'mr' ? 'Vui long nhap MR IID.' : 'Vui long nhap commit SHA.');
			return;
		}

		try {
			setChangedFilesLoading(true);
			setChangedFilesError(null);

			const data = await gitlabService.getChangedFiles(effectiveProjectId, {
				mrIid: changedFileMode === 'mr' ? trimmed : undefined,
				commitSha: changedFileMode === 'commit' ? trimmed : undefined,
			});

			setChangedFiles(data);
		} catch (err: any) {
			const message = err?.response?.data?.message || 'Khong the tai danh sach file thay doi.';
			setChangedFilesError(message);
			setChangedFiles([]);
		} finally {
			setChangedFilesLoading(false);
		}
	};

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

	if (checkingAccess) {
		return (
			<section className="dashboard-section">
				<div className="empty-card">
					<p>Đang kiểm tra quyền truy cập vào project...</p>
				</div>
			</section>
		);
	}

	if (accessDeniedMessage) {
		return (
			<section className="dashboard-section">
				<div className="access-denied-card">
					<h2>Khong duoc phep truy cap</h2>
					<p>{accessDeniedMessage}</p>
					<p className="helper-text"> Vui lòng liên hệ với Owner/Mentor để được thêm vào project.</p>
				</div>
			</section>
		);
	}

	return (
		<section className="dashboard-section gitlab-page">
			<div className="section-header gitlab-header">
				<div>
					<h2>DevOps Dashboard + Security</h2>
					<p>
						Project: <strong>{project?.name ?? `#${effectiveProjectId}`}</strong>
					</p>
					<p className="helper-text">Permission cua ban: {myPermissions.length > 0 ? myPermissions.join(', ') : 'Khong co permission dac biet (chi xem co ban).'}</p>
					{skipPermissionChecks ? (
						<p className="helper-text"> Đồng bộ theo project #{effectiveProjectId}.</p>
					) : null}
				</div>
				<div className="gitlab-actions">
					<button type="button" className="btn btn-info" onClick={() => navigate(`/projects/${effectiveProjectId}/gitlab/issues`)} title="Xem danh sach GitLab Issues">
						 Issues
					</button>
					<button type="button" className="btn btn-secondary" onClick={() => void loadGitlabData(effectiveProjectId)} disabled={loadingData || syncing}>
						Refresh
					</button>
					<button
						type="button"
						className="btn btn-primary"
						onClick={() => void handleSyncAll()}
						disabled={!canSync || syncing}
						title={canSync ? 'Dong bo toan bo du lieu GitLab' : 'Ban chua co quyen sync du lieu GitLab cho project nay'}
					>
						{syncing ? 'Dang sync...' : 'Sync All'}
					</button>
				</div>
			</div>

			{notice ? <div className="info-banner">{notice}</div> : null}
			{error ? <div className="error-banner">{error}</div> : null}

			{configMissing ? (
				<div className="empty-card">
					<h3>Project chua co GitLab config</h3>
					<p>
						Chua the hien thi commits, merge requests, pipelines va vulnerabilities. Vui long cau hinh GitLab cho project truoc khi test dashboard.
					</p>
				</div>
			) : null}

			{!configMissing && (
				<>
					<div className="gitlab-kpi-grid">
						<article className="kpi-card">
							<p>Total Commits</p>
							<strong>{kpis.commits}</strong>
						</article>
						<article className="kpi-card">
							<p>Open MRs</p>
							<strong>{kpis.openMrs}</strong>
						</article>
						<article className="kpi-card">
							<p>Pipeline Success Rate</p>
							<strong>{kpis.successRate}%</strong>
						</article>
						<article className="kpi-card">
							<p>Avg Coverage</p>
							<strong>{kpis.avgCoverage}%</strong>
						</article>
						<article className="kpi-card">
							<p>Open Vulnerabilities</p>
							<strong>{kpis.openVulns}</strong>
						</article>
						<article className="kpi-card danger">
							<p>Critical Open</p>
							<strong>{kpis.criticalOpen}</strong>
						</article>
					</div>

					<section className="gitlab-panel">
						<div className="section-header">
							<h3>Recent Commits</h3>
							<p>{commits.length} ban ghi</p>
						</div>
						<div className="table-shell">
							<div className="table-header gitlab-commit-row">
								<span>Hash</span>
								<span>Message</span>
								<span>Committed At</span>
							</div>
							{commits.slice(0, 8).map((item) => (
								<div key={item.id} className="table-row gitlab-commit-row">
									<span>#{item.commit_hash.slice(0, 8)}</span>
									<span>{item.message}</span>
									<span>{formatDate(item.committed_at)}</span>
								</div>
							))}
							{commits.length === 0 ? <div className="table-row">Chua co commit data.</div> : null}
						</div>
					</section>

					<div className="gitlab-split-grid">
						<section className="gitlab-panel">
							<div className="section-header">
								<h3>Merge Requests</h3>
								<p>{mergeRequests.length} ban ghi</p>
							</div>
							<div className="table-shell">
								<div className="table-header gitlab-mr-row">
									<span>Title</span>
									<span>Status</span>
									<span>Updated</span>
								</div>
								{mergeRequests.slice(0, 8).map((item) => (
									<div key={item.id} className="table-row gitlab-mr-row">
										<span>{item.title}</span>
										<span className={`status-pill status-${item.status.toLowerCase()}`}>{item.status}</span>
										<span>{formatDate(item.updated_at)}</span>
									</div>
								))}
								{mergeRequests.length === 0 ? <div className="table-row">Chua co merge request data.</div> : null}
							</div>
						</section>

						<section className="gitlab-panel">
							<div className="section-header">
								<h3>Pipelines</h3>
								<p>{pipelines.length} ban ghi</p>
							</div>
							<div className="table-shell">
								<div className="table-header gitlab-pipeline-row">
									<span>Status</span>
									<span>Coverage</span>
									<span>Duration</span>
								</div>
								{pipelines.slice(0, 8).map((item) => (
									<div key={item.id} className="table-row gitlab-pipeline-row">
										<span className={`status-pill status-${item.status.toLowerCase()}`}>{item.status}</span>
										<span>{item.coverage ?? 0}%</span>
										<span>{item.duration_seconds ? `${item.duration_seconds}s` : '-'}</span>
									</div>
								))}
								{pipelines.length === 0 ? <div className="table-row">Chua co pipeline data.</div> : null}
							</div>
						</section>
					</div>

					<section className="gitlab-panel">
						<div className="section-header">
							<h3>Changed Files</h3>
							<p>{changedFiles.length} file(s)</p>
						</div>

						<div className="gitlab-filters" style={{ alignItems: 'end' }}>
							<label>
								Type
								<select
									value={changedFileMode}
									onChange={(event) => {
										setChangedFileMode(event.target.value as 'mr' | 'commit');
										setChangedFiles([]);
										setChangedFilesError(null);
									}}
								>
									<option value="mr">MR IID</option>
									<option value="commit">Commit SHA</option>
								</select>
							</label>
							<label style={{ minWidth: '260px' }}>
								{changedFileMode === 'mr' ? 'MR IID' : 'Commit SHA'}
								<input
									type="text"
									value={changedFileInput}
									onChange={(event) => setChangedFileInput(event.target.value)}
									placeholder={changedFileMode === 'mr' ? 'Vi du: 1' : 'Vi du: 3f9f4e7...'}
								/>
							</label>
							<button
								type="button"
								className="btn btn-secondary"
								onClick={() => void handleLoadChangedFiles()}
								disabled={changedFilesLoading}
							>
								{changedFilesLoading ? 'Dang tai...' : 'Load Changed Files'}
							</button>
						</div>

						{changedFilesError ? <div className="error-banner">{changedFilesError}</div> : null}

						{changedFiles.length === 0 && !changedFilesLoading && !changedFilesError ? (
							<div className="helper-text">Nhap MR IID hoac commit SHA de lay danh sach file thay doi.</div>
						) : null}

						{changedFiles.length > 0 ? (
							<div className="table-shell" style={{ marginTop: '10px' }}>
								{changedFiles.map((file, index) => {
									const key = `${file.old_path}-${file.new_path}-${index}`;
									return (
										<details key={key} className="table-row" style={{ display: 'block' }}>
											<summary style={{ cursor: 'pointer', fontWeight: 600 }}>
												{file.new_path}
												{file.new_file ? ' [NEW]' : ''}
												{file.deleted_file ? ' [DELETED]' : ''}
												{file.renamed_file ? ' [RENAMED]' : ''}
												{file.too_large ? ' [TOO LARGE]' : ''}
											</summary>
											{file.renamed_file ? (
												<p className="helper-text" style={{ marginTop: '6px' }}>
													{file.old_path} {'->'} {file.new_path}
												</p>
											) : null}
											<pre className="gitlab-diff-pre">
												{renderDiffLines(file.diff)}
											</pre>
										</details>
									);
								})}
							</div>
						) : null}
					</section>

					<section className="gitlab-panel">
						<div className="section-header">
							<h3>Security - Vulnerabilities</h3>
							<div className="gitlab-actions">
								<button
									type="button"
									className="btn btn-secondary"
									onClick={() => void handleSyncVulnerabilities()}
									disabled={!canSync || syncing}
									title={canSync ? 'Dong bo vulnerabilities' : 'Ban chua co quyen sync vulnerabilities cho project nay'}
								>
									Sync Vulnerabilities
								</button>
							</div>
						</div>

						<div className="gitlab-filters">
							<label>
								Severity
								<select value={severityFilter} onChange={(e) => setSeverityFilter(e.target.value as 'ALL' | VulnerabilitySeverity)}>
									<option value="ALL">ALL</option>
									<option value="CRITICAL">CRITICAL</option>
									<option value="HIGH">HIGH</option>
									<option value="MEDIUM">MEDIUM</option>
									<option value="LOW">LOW</option>
								</select>
							</label>
							<label>
								Status
								<select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as 'ALL' | VulnerabilityStatus)}>
									<option value="ALL">ALL</option>
									<option value="OPEN">OPEN</option>
									<option value="IN_PROGRESS">IN_PROGRESS</option>
									<option value="FIXED">FIXED</option>
									<option value="VERIFIED">VERIFIED</option>
								</select>
							</label>
						</div>

						<div className="table-shell">
							<div className="table-header gitlab-vuln-row">
								<span>Issue</span>
								<span>Severity</span>
								<span>Status</span>
								<span>Detected</span>
							</div>
							{filteredVulnerabilities.map((item) => (
								<div key={item.id} className="table-row gitlab-vuln-row">
									<span>
										<strong>{item.short_title || item.title}</strong>
										<small className="helper-text">{item.risk_summary || 'Security risk can impact quality and safety.'}</small>
									</span>
									<span className={`severity-pill severity-${item.severity.toLowerCase()}`}>{item.severity}</span>
									<span>
										<select
											value={item.status}
											onChange={(e) => void handleUpdateVulnerabilityStatus(item.id, e.target.value as VulnerabilityStatus)}
											disabled={!canUpdateVulnerability}
										>
											<option value="OPEN">OPEN</option>
											<option value="IN_PROGRESS">IN_PROGRESS</option>
											<option value="FIXED">FIXED</option>
											<option value="VERIFIED">VERIFIED</option>
										</select>
									</span>
									<span>{formatDate(item.detected_at)}</span>
								</div>
							))}
							{filteredVulnerabilities.length === 0 ? <div className="table-row">Khong co vulnerability phu hop bo loc.</div> : null}
						</div>
					</section>
				</>
			)}

			{loadingData ? <div className="helper-text">Dang tai du lieu GitLab...</div> : null}
		</section>
	);
}
