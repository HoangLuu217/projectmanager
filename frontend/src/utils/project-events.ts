export const PROJECTS_REFRESH_EVENT = 'projects:refresh';
export const FAVORITE_PROJECTS_UPDATED_EVENT = 'projects:favorites-updated';

export type ProjectsRefreshDetail = {
  projectId: number;
  mode: 'local' | 'gitlab';
};

export const emitProjectsRefresh = (detail: ProjectsRefreshDetail) => {
  window.dispatchEvent(new CustomEvent<ProjectsRefreshDetail>(PROJECTS_REFRESH_EVENT, { detail }));
};

export type FavoriteProjectSummary = {
  id: number;
  name: string;
  description?: string | null;
  created_by: number;
  gitlabProjectId?: string | null;
  gitlabProjectUrl?: string | null;
  status?: string;
};

export type FavoriteProjectsUpdatedDetail = {
  favorites: FavoriteProjectSummary[];
};

export const emitFavoriteProjectsUpdated = (detail: FavoriteProjectsUpdatedDetail) => {
  window.dispatchEvent(new CustomEvent<FavoriteProjectsUpdatedDetail>(FAVORITE_PROJECTS_UPDATED_EVENT, { detail }));
};
