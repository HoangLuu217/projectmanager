import axiosInstance from '../api/axiosInstance';

export const commentService = {
  getByTask(taskId: number) {
    return axiosInstance.get(`/comments/task/${taskId}`);
  },

  create(data: any) {
    return axiosInstance.post('/comments', data);
  },
};