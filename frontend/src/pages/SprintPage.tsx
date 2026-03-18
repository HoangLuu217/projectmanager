import { useEffect, useState } from 'react';
import { sprintService } from '../services/sprint.service';
import SprintSidebar from '../components/dashboard/SprintSidebar';
import TaskBoard from '../components/dashboard/TaskBoard';
import { useParams } from 'react-router-dom';

type Sprint = {
  id: number;
  name: string;
};

export default function SprintPage() {
  const { id } = useParams();
  const projectId = Number(id);

  const [sprints, setSprints] = useState<Sprint[]>([]);
  const [selectedSprint, setSelectedSprint] = useState<Sprint | null>(null);

  useEffect(() => {
    const load = async () => {
      try {
        const res = await sprintService.getByProject(projectId);
        const data = res.data || [];

        setSprints(data);
        setSelectedSprint(data[0] || null);
      } catch (err) {
        console.error('Load sprint error:', err);
      }
    };

    if (projectId) load();
  }, [projectId]);

  return (
    <div style={{ display: 'flex', height: '100%' }}>
      <SprintSidebar
        sprints={sprints}
        selectedSprint={selectedSprint}
        onSelect={setSelectedSprint}
      />

      <div style={{ flex: 1, padding: 16 }}>
        {!selectedSprint ? (
          <p>No sprint found</p>
        ) : (
          <TaskBoard sprintId={selectedSprint.id} />
        )}
      </div>
    </div>
  );
}