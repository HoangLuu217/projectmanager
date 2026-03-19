import { useEffect, useState } from 'react';
import { sprintService } from '../services/sprint.service';
import { useParams, useNavigate } from 'react-router-dom';

export default function SprintPage() {
  const { id } = useParams();
  const projectId = Number(id);
  const navigate = useNavigate();

  const [sprints, setSprints] = useState<any[]>([]);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editData, setEditData] = useState<any>({});

  const [form, setForm] = useState({
    name: '',
    goal: '',
    start_date: '',
    end_date: '',
  });

  // ================= LOAD =================
  const load = async () => {
    const res = await sprintService.getByProject(projectId);
    setSprints(res.data || []);
  };

  useEffect(() => {
    if (projectId) load();
  }, [projectId]);

  // ================= VALIDATE =================
  const validate = () => {
    if (!form.name.trim()) return 'Name is required';
    if (!form.start_date || !form.end_date)
      return 'Start & End date required';

    if (form.end_date < form.start_date)
      return 'End date must be after start date';

    return null;
  };

  // ================= CREATE =================
  const handleCreate = async () => {
    const error = validate();
    if (error) {
      alert(error);
      return;
    }

    try {
      await sprintService.create({
        name: form.name.trim(),
        goal: form.goal || '',
        start_date: form.start_date,
        end_date: form.end_date,
        project_id: projectId,
        status: 'PLANNING',
      });

      setForm({
        name: '',
        goal: '',
        start_date: '',
        end_date: '',
      });

      load();
    } catch (err: any) {
      console.log(err.response?.data);
      alert('Create failed');
    }
  };

  // ================= UPDATE =================
  const handleSave = async (id: number) => {
    if (!editData.name?.trim()) {
      alert('Name is required');
      return;
    }

    if (editData.end_date < editData.start_date) {
      alert('Invalid date');
      return;
    }

    try {
      await sprintService.update(id, {
        name: editData.name.trim(),
        goal: editData.goal,
        start_date: editData.start_date,
        end_date: editData.end_date,
      });

      setEditingId(null);
      load();
    } catch (err: any) {
      console.log(err.response?.data);
      alert('Update failed');
    }
  };

  // ================= DELETE =================
  const handleDelete = async (id: number) => {
    if (!confirm('Delete sprint?')) return;
    await sprintService.delete(id);
    load();
  };

  const handleStart = async (id: number) => {
    await sprintService.start(id);
    load();
  };

  const handleComplete = async (id: number) => {
    await sprintService.complete(id);
    load();
  };

  return (
    <div className="content-area">
      {/* HEADER */}
      <div className="section-header">
        <h2>Project #{projectId} - Sprints</h2>
        <p>Manage all sprints of your project</p>
      </div>

      {/* CREATE FORM */}
      <div className="table-shell" style={{ padding: 16 }}>
        <div className="form-actions" style={{ flexWrap: 'wrap' }}>
          <input
            className="input-field"
            placeholder="Sprint name"
            maxLength={255}
            value={form.name}
            onChange={(e) =>
              setForm({ ...form, name: e.target.value })
            }
          />

          <input
            className="input-field"
            placeholder="Goal"
            maxLength={255}
            value={form.goal}
            onChange={(e) =>
              setForm({ ...form, goal: e.target.value })
            }
          />

          <input
            type="date"
            className="input-field"
            value={form.start_date}
            onChange={(e) =>
              setForm({ ...form, start_date: e.target.value })
            }
          />

          <input
            type="date"
            className="input-field"
            min={form.start_date}
            value={form.end_date}
            onChange={(e) =>
              setForm({ ...form, end_date: e.target.value })
            }
          />

          <button onClick={handleCreate} className="btn btn-primary">
            + Add Sprint
          </button>
        </div>
      </div>

      {/* TABLE */}
      <div className="table-shell">
        <div className="table-header">
          <div>Name</div>
          <div>Goal</div>
          <div>Start</div>
          <div>End</div>
          <div>Status</div>
          <div>Actions</div>
        </div>

        {sprints.map((s) => (
          <div key={s.id} className="table-row">
            {/* NAME */}
            <div
              className="cursor-pointer text-blue-600"
              onClick={() => navigate(`/sprint/${s.id}/tasks`)}
            >
              {editingId === s.id ? (
                <input
                  className="input-field"
                  value={editData.name}
                  onChange={(e) =>
                    setEditData({
                      ...editData,
                      name: e.target.value,
                    })
                  }
                />
              ) : (
                s.name
              )}
            </div>

            {/* GOAL */}
            <div>
              {editingId === s.id ? (
                <input
                  className="input-field"
                  value={editData.goal}
                  onChange={(e) =>
                    setEditData({
                      ...editData,
                      goal: e.target.value,
                    })
                  }
                />
              ) : (
                s.goal
              )}
            </div>

            {/* DATE */}
            <div>
              {editingId === s.id ? (
                <input
                  type="date"
                  className="input-field"
                  value={editData.start_date}
                  onChange={(e) =>
                    setEditData({
                      ...editData,
                      start_date: e.target.value,
                    })
                  }
                />
              ) : (
                s.start_date
              )}
            </div>

            <div>
              {editingId === s.id ? (
                <input
                  type="date"
                  className="input-field"
                  min={editData.start_date}
                  value={editData.end_date}
                  onChange={(e) =>
                    setEditData({
                      ...editData,
                      end_date: e.target.value,
                    })
                  }
                />
              ) : (
                s.end_date
              )}
            </div>

            {/* STATUS */}
            <div>
              <span className="status-pill">{s.status}</span>
            </div>

            {/* ACTIONS */}
            <div className="flex gap-2 flex-wrap">
              {editingId === s.id ? (
                <>
                  <button
                    onClick={() => handleSave(s.id)}
                    className="btn btn-primary"
                  >
                    Save
                  </button>

                  <button
                    onClick={() => setEditingId(null)}
                    className="btn btn-secondary"
                  >
                    Cancel
                  </button>
                </>
              ) : (
                <>
                  <button
                    onClick={() => {
                      setEditingId(s.id);
                      setEditData(s);
                    }}
                    className="btn btn-secondary"
                  >
                    Edit
                  </button>

                  <button
                    onClick={() => handleStart(s.id)}
                    className="btn btn-secondary"
                  >
                    Start
                  </button>

                  <button
                    onClick={() => handleComplete(s.id)}
                    className="btn btn-secondary"
                  >
                    Done
                  </button>

                  <button
                    onClick={() => handleDelete(s.id)}
                    className="btn btn-secondary"
                  >
                    🗑
                  </button>
                </>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}