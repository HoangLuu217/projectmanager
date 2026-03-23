export const PROJECTS_REFRESH_EVENT = 'projects:refresh';

export type ProjectsRefreshDetail = {
  projectId: number;
  mode: 'local' | 'gitlab';
};

export const emitProjectsRefresh = (detail: ProjectsRefreshDetail) => {
  window.dispatchEvent(new CustomEvent<ProjectsRefreshDetail>(PROJECTS_REFRESH_EVENT, { detail }));
};
