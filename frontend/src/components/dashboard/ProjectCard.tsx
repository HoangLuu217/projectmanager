import { useState } from 'react';
import type { Project, ProjectMember } from '../../services/project.service';
import type { ProjectRole } from '../../types/project';

const roleLabels: Record<ProjectRole, string> = {
  owner: 'Owner',
  mentor: 'Mentor',
  developer: 'Developer',
  viewer: 'Viewer',
};

type ProjectCardProps = {
  project: Project;
  ownerLabel: string;
  membersCount: number;
  membership?: ProjectMember | null;
  onRequestJoin?: (projectId: number, role: ProjectRole) => void;
  isJoinPending?: boolean;
};

export const ProjectCard = ({
  project,
  ownerLabel,
  membersCount,
  membership,
  onRequestJoin,
  isJoinPending,
}: ProjectCardProps) => {
  const [selectedRole, setSelectedRole] = useState<ProjectRole>('developer');

  return (
    <article className="project-card">
      <div className="project-card__header">
        <h3>{project.name}</h3>
        <span className="project-chip">{membership ? roleLabels[membership.role] : 'Open'}</span>
      </div>
      <p className="project-description">{project.description || 'No description provided yet.'}</p>
      <div className="project-meta">
        <span>Owner: {ownerLabel}</span>
        <span>{membersCount} members</span>
      </div>

      <div className="project-actions">
        <button type="button" className="btn btn-secondary">View Project</button>
        {membership ? (
          <button type="button" className="btn btn-primary">Open Project</button>
        ) : (
          <>
            <select
              className="role-select"
              value={selectedRole}
              onChange={(event) => setSelectedRole(event.target.value as ProjectRole)}
            >
              <option value="mentor">Mentor</option>
              <option value="developer">Developer</option>
              <option value="viewer">Viewer</option>
            </select>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => onRequestJoin?.(project.id, selectedRole)}
              disabled={isJoinPending}
            >
              {isJoinPending ? 'Request Pending' : 'Request to Join'}
            </button>
          </>
        )}
      </div>
    </article>
  );
};
