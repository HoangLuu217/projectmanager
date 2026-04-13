import type { Project, ProjectMember } from '../../services/project.service';
import { ProjectCard } from './ProjectCard';

type ProjectListProps = {
  title: string;
  subtitle?: string;
  projects: Project[];
  membersByProject: Record<number, ProjectMember[]>;
  currentMemberByProject: Record<number, ProjectMember | null>;
  emptyState: string;
};

export const ProjectList = ({
  title,
  subtitle,
  projects,
  membersByProject,
  currentMemberByProject,
  emptyState,
}: ProjectListProps) => {
  return (
    <section className="dashboard-section">
      <div className="section-header">
        <div>
          <h2>{title}</h2>
          {subtitle && <p>{subtitle}</p>}
        </div>
      </div>

      {projects.length === 0 ? (
        <div className="empty-card">
          <p>{emptyState}</p>
        </div>
      ) : (
        <div className="project-grid">
          {projects.map((project) => {
            const members = membersByProject[project.id] ?? [];
            const membership = currentMemberByProject[project.id] ?? null;
            const ownerLabel = `User #${project.created_by}`;

            return (
              <ProjectCard
                key={project.id}
                project={project}
                ownerLabel={ownerLabel}
                membersCount={members.length}
                membership={membership}
              />
            );
          })}
        </div>
      )}
    </section>
  );
};
