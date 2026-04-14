import api from '../api/axiosInstance';

export const permissionService = {
  /**
   * Get current user's permissions for a project
   */
  async getMyPermissions(projectId: number) {
    try {
      const res = await api.get(`/projects/${projectId}/my-permissions`);
      return res.data || [];
    } catch (err: any) {
      console.error('Failed to fetch permissions:', err);
      return [];
    }
  },

  /**
   * Check if user has specific permission
   */
  hasPermission(permissions: string[], permission: string): boolean {
    return permissions.includes(permission);
  },

  /**
   * Check if user can create sprint
   */
  canCreateSprint(permissions: string[]): boolean {
    return this.hasPermission(permissions, 'CREATE_SPRINT');
  },

  /**
   * Check if user can update sprint
   */
  canUpdateSprint(permissions: string[]): boolean {
    return this.hasPermission(permissions, 'UPDATE_SPRINT');
  },

  /**
   * Check if user can delete sprint
   */
  canDeleteSprint(permissions: string[]): boolean {
    return this.hasPermission(permissions, 'DELETE_SPRINT');
  },

  /**
   * Check if user can create task
   */
  canCreateTask(permissions: string[]): boolean {
    return this.hasPermission(permissions, 'CREATE_TASK');
  },

  /**
   * Check if user can update task
   */
  canUpdateTask(permissions: string[]): boolean {
    return this.hasPermission(permissions, 'UPDATE_TASK');
  },

  /**
   * Check if user can delete task
   */
  canDeleteTask(permissions: string[]): boolean {
    return this.hasPermission(permissions, 'DELETE_TASK');
  },

  /**
   * Check if user can view task
   */
  canViewTask(permissions: string[]): boolean {
    return this.hasPermission(permissions, 'VIEW_TASK');
  },
};
