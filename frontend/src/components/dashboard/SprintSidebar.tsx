import { useState } from 'react';
import { sprintService } from '../../services/sprint.service';

export default function SprintSidebar({
  sprints,
  selectedSprint,
  onSelect,
}: any) {
  const [name, setName] = useState('');
  const [editId, setEditId] = useState<number | null>(null);

  const handleCreate = async () => {
    if (!name) return;
    await sprintService.create({ name, project_id: 1 });
    window.location.reload();
  };

  const handleUpdate = async (id: number) => {
    await sprintService.update(id, { name });
    setEditId(null);
    window.location.reload();
  };

  const handleDelete = async (id: number) => {
    await sprintService.delete(id);
    window.location.reload();
  };

  const handleStart = async (id: number) => {
    await sprintService.start(id);
    window.location.reload();
  };

  const handleComplete = async (id: number) => {
    await sprintService.complete(id);
    window.location.reload();
  };

  return (
    <div style={{ width: 260 }}>
      <h3>Sprints</h3>

      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="New sprint"
      />
      <button onClick={handleCreate}>Add</button>

      {sprints.map((s: any) => (
        <div
          key={s.id}
          style={{
            padding: 10,
            background: selectedSprint?.id === s.id ? '#ddd' : '',
            marginTop: 5,
          }}
        >
          {editId === s.id ? (
            <>
              <input onChange={(e) => setName(e.target.value)} />
              <button onClick={() => handleUpdate(s.id)}>Save</button>
            </>
          ) : (
            <div onClick={() => onSelect(s)}>{s.name}</div>
          )}

          <div className="flex gap-1 mt-1">
            <button onClick={() => setEditId(s.id)}>✏️</button>
            <button onClick={() => handleDelete(s.id)}>🗑</button>
            <button onClick={() => handleStart(s.id)}>▶</button>
            <button onClick={() => handleComplete(s.id)}>✔</button>
          </div>
        </div>
      ))}
    </div>
  );
}