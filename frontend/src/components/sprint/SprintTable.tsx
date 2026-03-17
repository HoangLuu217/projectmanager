import { useEffect, useState } from 'react';
import { sprintService } from '../../services/sprint.service';

export default function SprintTable({ projectId, onSelect }: any) {
  const [sprints, setSprints] = useState<any[]>([]);

  useEffect(() => {
    sprintService.getByProject(projectId).then((res) => {
      setSprints(res.data);
    });
  }, [projectId]);

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'ACTIVE':
        return 'bg-green-100 text-green-600';
      case 'PLANNING':
        return 'bg-yellow-100 text-yellow-600';
      case 'COMPLETED':
        return 'bg-gray-200 text-gray-600';
      default:
        return 'bg-gray-100';
    }
  };

  return (
    <div className="bg-white rounded-2xl shadow p-4">
      <h2 className="text-lg font-semibold mb-4">Sprint</h2>

      <table className="w-full text-sm">
        <thead>
          <tr className="text-left border-b">
            <th className="pb-2">Name</th>
            <th>Status</th>
            <th></th>
          </tr>
        </thead>

        <tbody>
          {sprints.map((s) => (
            <tr
              key={s.id}
              className="border-b hover:bg-gray-50 cursor-pointer"
              onClick={() => onSelect(s)}
            >
              <td className="py-2 font-medium">{s.name}</td>

              <td>
                <span
                  className={`px-2 py-1 rounded-lg text-xs ${getStatusColor(
                    s.status
                  )}`}
                >
                  {s.status}
                </span>
              </td>

              <td className="text-right text-gray-400">→</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}