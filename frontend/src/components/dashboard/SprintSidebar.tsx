import { useState } from 'react';
import { sprintService } from '../../services/sprint.service';

export default function SprintSidebar({
  sprints,
  selectedSprint,
  onSelect,
}: any) {
  const [name, setName] = useState('');

  const handleCreate = async () => {
    if (!name) return;
    await sprintService.create({ name });
    window.location.reload(); // nhanh gọn
  };

  return (
    <div style={{ width: 250 }}>
      <h3>Sprints</h3>

      <div>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="New sprint"
        />
        <button onClick={handleCreate}>Add</button>
      </div>

      {sprints.map((s: any) => (
        <div
          key={s.id}
          onClick={() => onSelect(s)}
          style={{
            padding: 10,
            background: selectedSprint?.id === s.id ? '#ddd' : '',
          }}
        >
          {s.name}
        </div>
      ))}
    </div>
  );
}