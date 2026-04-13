import api from '../api/axiosInstance';

// ============================================
// TASK SERVICE - Task management
// ============================================

export const adminTaskService = {
  getBySprint(sprintId: number) {
    return api.get(`/tasks/sprint/${sprintId}`);
  },

  getByProject(projectId: number) {
    return api.get(`/tasks/project/${projectId}`);
  },

  create(data: any) {
    return api.post('/tasks', data);
  },

  update(id: number, data: any) {
    return api.put(`/tasks/${id}`, data);
  },

  changeStatus(id: number, status: string) {
    return api.patch(`/tasks/${id}/status`, { status });
  },

  moveToSprint(id: number, sprint_id: number) {
    return api.patch(`/tasks/${id}/move`, { sprint_id });
  },

  assign(id: number, userId: number) {
    return api.patch(`/tasks/${id}/assign`, { userId });
  },

  delete(id: number) {
    return api.delete(`/tasks/${id}`);
  },
};

// ============================================
// COMMENT SERVICE - Task comments & replies
// ============================================

export const adminCommentService = {
  getByTask(taskId: number) {
    return api.get(`/comments/task/${taskId}`);
  },

  getByProject(projectId: number) {
    return api.get(`/comments/project/${projectId}`);
  },

  create(data: any) {
    return api.post('/comments', data);
  },

  update(id: number, content: string) {
    return api.put(`/comments/${id}`, { content });
  },

  delete(id: number) {
    return api.delete(`/comments/${id}`);
  },
};

// Backward compatibility exports
export const taskService = adminTaskService;
export const commentService = adminCommentService;
