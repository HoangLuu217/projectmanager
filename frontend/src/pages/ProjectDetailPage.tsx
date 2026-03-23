import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { projectService, type Project, type ProjectMember } from '../services/project.service';

export const ProjectDetailPage = () => {
	const { id } = useParams();
	const projectId = Number(id);
	const [project, setProject] = useState<Project | null>(null);
	const [members, setMembers] = useState<ProjectMember[]>([]);
	const [loading, setLoading] = useState(true);
	const [tokenLoading, setTokenLoading] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [tokenMessage, setTokenMessage] = useState<string | null>(null);

	useEffect(() => {
		void loadProject();
	}, [projectId]);

	const loadProject = async () => {
		if (!Number.isFinite(projectId)) {
			setError('Invalid project id.');
			setLoading(false);
			return;
		}

		try {
			setLoading(true);
			setError(null);

			const [projectData, memberData] = await Promise.all([
				projectService.getProjectById(projectId),
				projectService.getProjectMembers(projectId),
			]);

			setProject(projectData);
			setMembers(memberData);
		} catch (err: any) {
			const message = err?.response?.data?.error || 'Unable to load project details.';
			setError(message);
		} finally {
			setLoading(false);
		}
	};

	const handleRotateToken = async () => {
		try {
			setTokenLoading(true);
			setTokenMessage(null);
			const result = await projectService.rotateGitlabAccessToken(projectId, {});
			const expiresAtText = result.expiresAt ? new Date(result.expiresAt).toLocaleDateString() : 'no expiry';
			setTokenMessage(`Token rotated successfully. Expires: ${expiresAtText}`);
		} catch (err: any) {
			const message = err?.response?.data?.error || 'Failed to rotate GitLab access token.';
			setTokenMessage(message);
		} finally {
			setTokenLoading(false);
		}
	};

	if (loading) {
		return (
			<div className="page-shell">
				<p>Loading project details...</p>
			</div>
		);
	}

	if (error || !project) {
		return (
			<div className="page-shell">
				<p className="error-text">{error ?? 'Project not found.'}</p>
				<button type="button" className="btn btn-secondary" onClick={() => void loadProject()}>
					Try again
				</button>
			</div>
		);
	}

	return (
		<section className="dashboard-section">
			<div className="section-header project-detail-header">
				<div>
					<h2>{project.name}</h2>
					<p>{project.description || 'No description available.'}</p>
				</div>
				<div className="project-actions">
					<Link className="btn btn-secondary" to={`/projects/${projectId}/gitlab`}>
						DevOps & Security
					</Link>
					<Link className="btn btn-secondary" to={`/projects/${projectId}/teams`}>
						View Teams
					</Link>
					<button type="button" className="btn btn-primary" onClick={() => void handleRotateToken()} disabled={tokenLoading}>
						{tokenLoading ? 'Rotating token...' : 'Rotate GitLab Token'}
					</button>
				</div>
			</div>

			{tokenMessage ? (
				<div className="project-info-card">
					<p>{tokenMessage}</p>
				</div>
			) : null}

			<div className="project-info-grid">
				<article className="project-info-card">
					<p className="label">Status</p>
					<strong>{project.status ?? 'n/a'}</strong>
				</article>
				<article className="project-info-card">
					<p className="label">GitLab Project</p>
					{project.gitlabProjectUrl ? (
						<a href={project.gitlabProjectUrl} target="_blank" rel="noreferrer">
							Open repository
						</a>
					) : (
						<strong>Not linked</strong>
					)}
				</article>
			</div>

			<section className="dashboard-section">
				<div className="section-header">
					<h2>Members</h2>
					<p>{members.length} people in this project</p>
				</div>
				{members.length === 0 ? (
					<div className="empty-card">
						<p>No members found.</p>
					</div>
				) : (
					<div className="table-shell">
						<div className="table-header table-header-members">
							<span>User ID</span>
							<span>Role</span>
							<span>Joined At</span>
						</div>
						{members.map((member) => (
							<div className="table-row table-row-members" key={member.id}>
								<span>{member.userId}</span>
								<span className="role-pill">{member.role}</span>
								<span>{new Date(member.joinedAt).toLocaleString()}</span>
							</div>
						))}
					</div>
				)}
			</section>
		</section>
	);
};
