import api from '../api/axiosInstance';

export const commentService = {
  getByTask(taskId: number) {
    return api.get(`/comments/task/${taskId}`);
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