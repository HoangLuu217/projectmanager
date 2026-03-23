import { AppDataSource } from '../config/database';
import { TaskHistory } from '../models/task-history.model';
import { ProjectActivity } from '../models/project-activity.model';

class UserService {
  async getUserActivities(userId: number, limit: number = 50) {
    const taskHistoryRepo = AppDataSource.getRepository(TaskHistory);
    const projectActivityRepo = AppDataSource.getRepository(ProjectActivity);

    // Lấy task history của user
    const taskHistories = await taskHistoryRepo.find({
      where: { changed_by: userId },
      relations: ['task', 'changedByUser'],
      order: { changed_at: 'DESC' },
      take: limit,
    });

    // Lấy project activities của user
    const projectActivities = await projectActivityRepo.find({
      where: { user_id: userId },
      relations: ['project'],
      order: { created_at: 'DESC' },
      take: limit,
    });

    // Merge và sort cả 2 loại activity
    const combined = [
      ...taskHistories.map(th => ({
        id: `th-${th.id}`,
        type: 'task_change',
        description: `Changed ${th.field_name} from "${th.old_value}" to "${th.new_value}"`,
        project_id: th.task?.project_id ?? null,
        entity_type: 'task',
        entity_id: th.task_id.toString(),
        entity_name: th.task?.title || 'Unknown Task',
        timestamp: th.changed_at,
      })),
      ...projectActivities.map(pa => ({
        id: `pa-${pa.id}`,
        type: pa.type,
        description: pa.description || '',
        project_id: pa.project_id,
        entity_type: pa.entity_type,
        entity_id: pa.entity_id,
        project_name: pa.project?.name || 'Unknown Project',
        timestamp: pa.created_at,
      })),
    ]
      .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())
      .slice(0, limit);

    return combined;
  }
}

export const userService = new UserService();
