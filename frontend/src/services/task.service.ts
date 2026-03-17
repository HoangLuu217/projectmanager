import axiosInstance from '../api/axiosInstance';


export const getTasksBySprint = (sprintId: number) => {
  return axiosInstance.get(`/tasks/sprint/${sprintId}`);
};

export const createTask = (data: any) => {
  return axiosInstance.post('/tasks', data);
};

export const updateTask = (id: number, data: any) => {
  return axiosInstance.put(`/tasks/${id}`, data);
};

export const changeTaskStatus = (id: number, status: string) => {
  return axiosInstance.patch(`/tasks/${id}/status`, { status });
};

export const assignTask = (id: number, userId: number) => {
  return axiosInstance.patch(`/tasks/${id}/assign`, { userId });
};