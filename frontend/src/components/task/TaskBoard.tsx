import { useEffect, useState } from 'react';
import { getTasksBySprint } from '../../services/task.service';

const columns = [
  { key: 'todo', label: 'To Do' },
  { key: 'in_progress', label: 'In Progress' },
  { key: 'done', label: 'Done' },
];

export default function TaskBoard({ sprintId, onSelectTask }: any) {
  const [tasks, setTasks] = useState<any[]>([]);

  useEffect(() => {
    if (!sprintId) return;

    getTasksBySprint(sprintId).then((res) => {
      setTasks(res.data);
    });
  }, [sprintId]);

  return (
    <div className="grid grid-cols-3 gap-4">
      {columns.map((col) => (
        <div key={col.key} className="bg-gray-50 rounded-2xl p-3">
          <h3 className="font-semibold mb-3">{col.label}</h3>

          <div className="space-y-3">
            {tasks
              .filter((t) => t.status === col.key)
              .map((task) => (
                <div
                  key={task.id}
                  onClick={() => onSelectTask(task)}
                  className="bg-white p-3 rounded-xl shadow hover:shadow-md transition cursor-pointer"
                >
                  <div className="font-medium mb-1">{task.title}</div>

                  <div className="flex justify-between text-xs text-gray-500">
                    <span>{task.priority}</span>
                    <span>#{task.id}</span>
                  </div>
                </div>
              ))}
          </div>
        </div>
      ))}
    </div>
  );
}