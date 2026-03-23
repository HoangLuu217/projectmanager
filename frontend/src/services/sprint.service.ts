import api from '../api/axiosInstance';

export const sprintService = {
  getByProject(projectId: number) {
    return api.get(`/sprints/project/${projectId}`);
  },

  getById(id: number) {
    return api.get(`/sprints/${id}`);
  },

  create(data: any) {
    return api.post('/sprints', data);
  },

  update(id: number, data: any) {
    return api.put(`/sprints/${id}`, data);
  },

  start(id: number) {
    return api.patch(`/sprints/${id}/start`);
  },

  complete(id: number) {
    return api.patch(`/sprints/${id}/complete`);
  },

  delete(id: number) {
    return api.delete(`/sprints/${id}`);
  },
};