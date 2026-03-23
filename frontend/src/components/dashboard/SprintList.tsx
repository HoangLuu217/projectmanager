import { useEffect, useState } from 'react';
import { sprintService } from '../../services/sprint.service';

export default function SprintList({ projectId, onSelect }: any) {
  const [sprints, setSprints] = useState<any[]>([]);

  useEffect(() => {
    sprintService.getByProject(projectId).then((res) => {
      setSprints(res.data);
    });
  }, [projectId]);

  return (
    <div className="bg-white p-4 rounded-2xl shadow w-64">
      <h2 className="font-bold mb-3">Sprints</h2>

      {sprints.map((s) => (
        <div
          key={s.id}
          onClick={() => onSelect(s)}
          className="p-2 border rounded mb-2 cursor-pointer hover:bg-gray-100"
        >
          <div>{s.name}</div>
          <div className="text-xs text-gray-500">{s.status}</div>
        </div>
      ))}
    </div>
  );
}