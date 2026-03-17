import { useState } from 'react';
import SprintTable from '../components/sprint/SprintTable';
import TaskBoard from '../components/task/TaskBoard';
import CommentBox from '../components/comment/CommentBox';

export default function SprintPage() {
  const [sprint, setSprint] = useState<any>(null);
  const [task, setTask] = useState<any>(null);

  const projectId = 1;

  return (
    <div className="p-6 space-y-6">
      {/* Sprint Table */}
      <SprintTable
        projectId={projectId}
        onSelect={(s: any) => {
          setSprint(s);
          setTask(null);
        }}
      />

      {/* Board + Comment */}
      {sprint && (
        <div className="grid grid-cols-4 gap-4">
          <div className="col-span-3">
            <TaskBoard
              sprintId={sprint.id}
              onSelectTask={setTask}
            />
          </div>

          <div>
            {task && <CommentBox taskId={task.id} />}
          </div>
        </div>
      )}
    </div>
  );
}