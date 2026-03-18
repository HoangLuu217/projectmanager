import api from '../api/axiosInstance';

export type TaskHistoryItem = {
	id: number;
	task_id: number;
	changed_by: number;
	field_name: string;
	old_value: string | null;
	new_value: string | null;
	changed_at: string;
};

class TaskService {
	async getTaskHistory(taskId: number): Promise<TaskHistoryItem[]> {
		const response = await api.get<TaskHistoryItem[]>(`/tasks/${taskId}/history`);
		return response.data;
	}
}

export const taskService = new TaskService();

