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
    <div className="bg-white rounded-2xl p-4 shadow">
      <h2 className="text-lg font-semibold mb-3">Sprint</h2>

      {sprints.map((s) => (
        <div
          key={s.id}
          onClick={() => onSelect(s)}
          className="p-3 border rounded-xl mb-2 cursor-pointer hover:bg-gray-50"
        >
          <div className="font-medium">{s.name}</div>
          <div className="text-sm text-gray-500">{s.status}</div>
        </div>
      ))}
    </div>
  );
}