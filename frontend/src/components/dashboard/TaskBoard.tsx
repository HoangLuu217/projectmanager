import { useEffect, useState } from 'react';
import { taskService } from '../../services/task.service';
import TaskModal from './TaskModal';

const columns = [
  { key: 'NOT_STARTED', label: 'To Do' },
  { key: 'IN_PROGRESS', label: 'In Progress' },
  { key: 'IN_CODE_REVIEW', label: 'Code Review' },
  { key: 'IN_TEST', label: 'Testing' },
  { key: 'DONE', label: 'Done' },
];

export default function TaskBoard({ sprintId }: { sprintId: number }) {
  const [tasks, setTasks] = useState<any[]>([]);
  const [selectedTask, setSelectedTask] = useState<any>(null);
  const [newTitle, setNewTitle] = useState('');

  const loadTasks = async () => {
    const res = await taskService.getBySprint(sprintId);
    setTasks(res.data || []);
  };

  useEffect(() => {
    if (sprintId) loadTasks();
  }, [sprintId]);

  const handleCreate = async () => {
    if (!newTitle) return;
    await taskService.create({
      title: newTitle,
      sprint_id: sprintId,
    });
    setNewTitle('');
    loadTasks();
  };

  const handleUpdate = async (id: number) => {
    const title = prompt('New title');
    if (!title) return;

    await taskService.update(id, { title });
    loadTasks();
  };

  const handleMove = async (id: number) => {
    const sprint_id = prompt('Move to sprint id?');
    if (!sprint_id) return;

    await taskService.moveToSprint(id, Number(sprint_id));
    loadTasks();
  };

  const handleDelete = async (id: number) => {
    await taskService.delete(id);
    loadTasks();
  };

  const handleChangeStatus = async (id: number, status: string) => {
    await taskService.changeStatus(id, status);
    loadTasks();
  };

  return (
    <>
      {/* CREATE TASK */}
      <div className="mb-3 flex gap-2">
        <input
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
          placeholder="New task..."
          className="border p-2"
        />
        <button onClick={handleCreate} className="btn btn-primary">
          Add
        </button>
        
      </div>

      <div className="grid grid-cols-5 gap-4">
        {columns.map((col) => {
          const colTasks = tasks.filter((t) => t.status === col.key);

          return (
            <div key={col.key} className="bg-gray-50 p-3 rounded-2xl">
              <h3>{col.label}</h3>

              {colTasks.map((task) => (
                <div
                  key={task.id}
                  className="bg-white p-2 mb-2 cursor-pointer"
                  onClick={() => setSelectedTask(task)}
                >
                  <div>{task.title}</div>

                  <div className="flex gap-1 mt-2">
                    <button onClick={(e) => {
                      e.stopPropagation();
                      handleDelete(task.id);
                    }}>
                      🗑
                    </button>
                    <button onClick={(e) => {
  e.stopPropagation();
  handleUpdate(task.id);
}}>
✏️
</button>

<button onClick={(e) => {
  e.stopPropagation();
  handleMove(task.id);
}}>
📦
</button>

                    {columns.map((c) => (
                      <button
                        key={c.key}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleChangeStatus(task.id, c.key);
                        }}
                      >
                        {c.label}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          );
        })}
      </div>

      {/* MODAL */}
      {selectedTask && (
        <TaskModal
          task={selectedTask}
          onClose={() => setSelectedTask(null)}
        />
      )}
    </>
  );
}