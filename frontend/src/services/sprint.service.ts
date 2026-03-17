import { axiosInstance } from '../api/axiosInstance';

export type Sprint = {
  id: number;
  project_id: number;
  name: string;
  goal: string;
  start_date: string;
  end_date: string;
  status: 'PLANNING' | 'ACTIVE' | 'COMPLETED';
};

export const sprintService = {
  async getAll(): Promise<Sprint[]> {
    const res = await axiosInstance.get('/sprints');
    return res.data;
  },
};