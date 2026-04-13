import api from '../api/axiosInstance';

export type SearchResult = {
  id: number;
  name: string;
  description?: string | null;
  type: 'project' | 'task' | 'team' | 'user';
  project_id?: number;
  email?: string;
  avatar_url?: string;
  full_name?: string;
};

export type SearchResponse = SearchResult[];

export const searchService = {
  async searchProjects(query: string, limit: number = 10): Promise<SearchResult[]> {
    if (query.length < 2) return [];
    try {
      const response = await api.get<SearchResult[]>(`/projects/search/list`, {
        params: { query, limit },
      });
      return response.data;
    } catch (error) {
      console.error('Failed to search projects:', error);
      return [];
    }
  },

  async searchTasks(query: string, limit: number = 10): Promise<SearchResult[]> {
    if (query.length < 2) return [];
    try {
      const response = await api.get<SearchResult[]>(`/tasks/search/list`, {
        params: { query, limit },
      });
      return response.data;
    } catch (error) {
      console.error('Failed to search tasks:', error);
      return [];
    }
  },

  async searchTeams(query: string, limit: number = 10): Promise<SearchResult[]> {
    if (query.length < 2) return [];
    try {
      const response = await api.get<SearchResult[]>(`/teams/search/list`, {
        params: { query, limit },
      });
      return response.data;
    } catch (error) {
      console.error('Failed to search teams:', error);
      return [];
    }
  },

  async searchUsers(query: string, limit: number = 10): Promise<SearchResult[]> {
    if (query.length < 2) return [];
    try {
      const response = await api.get<SearchResult[]>(`/users/search`, {
        params: { query, limit },
      });
      return response.data.map((user: any) => ({
        ...user,
        type: 'user' as const,
      }));
    } catch (error) {
      console.error('Failed to search users:', error);
      return [];
    }
  },

  async searchAll(query: string, limit: number = 8): Promise<SearchResponse> {
    if (query.length < 2) return [];

    try {
      const [projects, tasks, teams, users] = await Promise.all([
        this.searchProjects(query, limit),
        this.searchTasks(query, limit),
        this.searchTeams(query, limit),
        this.searchUsers(query, limit),
      ]);

      // Combine and deduplicate by type and id
      const allResults = [...projects, ...tasks, ...teams, ...users];
      return allResults.slice(0, limit * 2);
    } catch (error) {
      console.error('Failed to search:', error);
      return [];
    }
  },
};
