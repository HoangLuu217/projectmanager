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
};

export const ProjectCard = ({
  project,
  ownerLabel,
  membersCount,
  membership,
}: ProjectCardProps) => {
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
        <button type="button" className="btn btn-primary">{membership ? 'Open Project' : 'Open Details'}</button>
      </div>
    </article>
  );
};
