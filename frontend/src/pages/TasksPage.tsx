import { useParams } from 'react-router-dom';
import TaskBoard from '../components/dashboard/TaskBoard';

export default function TaskPage() {
  const { id } = useParams();

  return (
    <div className="p-4 w-full h-full">
      <h1 className="text-xl font-bold mb-3">
        Sprint #{id} - Tasks
      </h1>

      <TaskBoard sprintId={Number(id)} />
    </div>
  );
}