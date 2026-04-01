import api from '../api/axiosInstance';

export const taskService = {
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
