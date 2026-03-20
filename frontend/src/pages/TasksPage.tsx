import { useParams } from 'react-router-dom';
import { useEffect, useState } from 'react';
import TaskBoard from '../components/dashboard/TaskBoard';
import { sprintService } from '../services/sprint.service';

export default function TaskPage() {
  const { id } = useParams();
  const sprintId = Number(id);
  const [projectId, setProjectId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchSprint = async () => {
      try {
        setLoading(true);
        const res = await sprintService.getById(sprintId);
        setProjectId(res.data.project_id);
        setError(null);
      } catch (err: any) {
        console.error('Failed to fetch sprint:', err);
        setError('Unable to load sprint');
      } finally {
        setLoading(false);
      }
    };

    if (sprintId) fetchSprint();
  }, [sprintId]);

  if (loading) return <div className="p-4">Loading...</div>;
  if (error || !projectId) return <div className="p-4 text-red-500">{error || 'Sprint not found'}</div>;

  return (
    <div className="p-4 w-full h-full">
      <h1 className="text-xl font-bold mb-3">
        Sprint #{id} - Tasks
      </h1>

      <TaskBoard sprintId={sprintId} projectId={projectId} />
    </div>
  );
}