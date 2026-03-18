import { useState } from 'react';
import SprintList from '../components/dashboard/SprintList';
import TaskBoard from '../components/dashboard/TaskBoard';
import CommentBox from '../components/dashboard/CommentBox';

export default function BoardPage() {
  const [selectedSprint, setSelectedSprint] = useState<any>(null);
  const [selectedTask, setSelectedTask] = useState<any>(null);

  const projectId = 1; 

  return (
    <div className="flex gap-4 p-4 h-screen">
      <SprintList projectId={projectId} onSelect={setSelectedSprint} />

      {selectedSprint && (
        <TaskBoard
          sprintId={selectedSprint.id}
          onSelectTask={setSelectedTask}
        />
      )}

      {selectedTask && <CommentBox taskId={selectedTask.id} />}
    </div>
  );
}