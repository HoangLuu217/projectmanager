import React, { useState, useEffect } from 'react';
import { GitlabIssue } from '../../services/gitlab.service';

interface GitlabIssueFormModalProps {
  isOpen: boolean;
  mode: 'create' | 'edit';
  initialData?: Partial<GitlabIssue>;
  projectMembers: Array<{ id: number; full_name: string }>;
  tasks: Array<{ id: number; title: string }>;
  onSubmit: (formData: any) => void;
  onClose: () => void;
}

export function GitlabIssueFormModal({
  isOpen,
  mode,
  initialData,
  projectMembers,
  tasks,
  onSubmit,
  onClose,
}: GitlabIssueFormModalProps) {
  const [formData, setFormData] = useState({
    title: initialData?.title || '',
    description: initialData?.description || '',
    labels: initialData?.labels?.join(', ') || '',
    assignee_id: initialData?.assignee_id ? String(initialData.assignee_id) : '',
    task_id: initialData?.task_id ? String(initialData.task_id) : '',
    due_date: initialData?.due_date || '',
    priority: initialData?.priority || 'MEDIUM',
  });

  const [selectedAssignee, setSelectedAssignee] = useState<number | null>(
    initialData?.assignee_id ? Number(initialData.assignee_id) : null
  );
  const [selectedTask, setSelectedTask] = useState<number | null>(
    initialData?.task_id ? Number(initialData.task_id) : null
  );
  const [openAssigneeDropdown, setOpenAssigneeDropdown] = useState(false);
  const [openTaskDropdown, setOpenTaskDropdown] = useState(false);

  // Update form data whenever initialData or modal opens
  useEffect(() => {
    if (isOpen) {
      setFormData({
        title: initialData?.title || '',
        description: initialData?.description || '',
        labels: initialData?.labels?.join(', ') || '',
        assignee_id: initialData?.assignee_id ? String(initialData.assignee_id) : '',
        task_id: initialData?.task_id ? String(initialData.task_id) : '',
        due_date: initialData?.due_date || '',
        priority: initialData?.priority || 'MEDIUM',
      });
      setSelectedAssignee(initialData?.assignee_id ? Number(initialData.assignee_id) : null);
      setSelectedTask(initialData?.task_id ? Number(initialData.task_id) : null);
    }
  }, [isOpen, initialData]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit({
      ...formData,
      assignee_id: selectedAssignee || null,
      task_id: selectedTask || null,
    });
  };

  const handleClose = () => {
    setFormData({
      title: '',
      description: '',
      labels: '',
      assignee_id: '',
      task_id: '',
      due_date: '',
      priority: 'MEDIUM',
    });
    setSelectedAssignee(null);
    setSelectedTask(null);
    setOpenAssigneeDropdown(false);
    setOpenTaskDropdown(false);
    onClose();
  };

  const getAssigneeName = (id: number | null) => {
    if (id === null) return '-- None --';
    return projectMembers.find(m => m.id === id)?.full_name || 'Unknown';
  };

  const getTaskName = (id: number | null) => {
    if (id === null) return '-- None (optional) --';
    const task = tasks.find(t => t.id === id);
    return task ? `Task #${task.id}: ${task.title}` : 'Unknown';
  };

  return (
    <div className="gitlab-issues-modal-overlay" onClick={handleClose}>
      <div
        className="gitlab-issues-modal-dialog"
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: '600px' }}
      >
        <div className="gitlab-issues-modal-header">
          <h2>{mode === 'create' ? 'Create New Issue' : 'Edit Issue'}</h2>
        </div>

        <div className="gitlab-issues-modal-body" style={{ maxHeight: '600px', overflowY: 'auto' }}>
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {/* Title */}
            <div>
              <label style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '13px', color: '#1f2937' }}>
                Title {mode === 'create' ? '*' : '(optional)'}
              </label>
              <input
                type="text"
                value={formData.title}
                onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                placeholder={mode === 'create' ? "Enter issue title" : "Leave blank to keep current title"}
                required={mode === 'create'}
                style={{
                  width: '100%',
                  padding: '8px 12px',
                  borderRadius: '8px',
                  border: '1px solid #d1d5db',
                  fontSize: '13px',
                  boxSizing: 'border-box',
                }}
              />
            </div>

            {/* Description */}
            <div>
              <label style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '13px', color: '#1f2937' }}>
                Description
              </label>
              <textarea
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                placeholder="Enter detailed description (optional)"
                rows={3}
                style={{
                  width: '100%',
                  padding: '8px 12px',
                  borderRadius: '8px',
                  border: '1px solid #d1d5db',
                  fontSize: '13px',
                  boxSizing: 'border-box',
                  fontFamily: 'inherit',
                }}
              />
            </div>

            {/* Priority */}
            <div>
              <label style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '13px', color: '#1f2937' }}>
                Priority
              </label>
              <div style={{ display: 'flex', gap: '8px' }}>
                {(['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'] as const).map((priority) => (
                  <button
                    key={priority}
                    type="button"
                    onClick={() => setFormData({ ...formData, priority: priority as 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' })}
                    style={{
                      padding: '6px 12px',
                      borderRadius: '8px',
                      border: formData.priority === priority ? 'none' : '1px solid #d1d5db',
                      background: formData.priority === priority ? '#3b82f6' : '#f3f4f6',
                      color: formData.priority === priority ? '#fff' : '#1f2937',
                      fontSize: '12px',
                      fontWeight: 600,
                      cursor: 'pointer',
                      transition: 'all 0.2s',
                    }}
                  >
                    {priority}
                  </button>
                ))}
              </div>
            </div>

            {/* Labels */}
            <div>
              <label style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '13px', color: '#1f2937' }}>
                Labels (comma-separated)
              </label>
              <input
                type="text"
                value={formData.labels}
                onChange={(e) => setFormData({ ...formData, labels: e.target.value })}
                placeholder="e.g.: bug, high, urgent"
                style={{
                  width: '100%',
                  padding: '8px 12px',
                  borderRadius: '8px',
                  border: '1px solid #d1d5db',
                  fontSize: '13px',
                  boxSizing: 'border-box',
                }}
              />
            </div>

            {/* Assigned To - Dropdown Button */}
            <div style={{ position: 'relative' }}>
              <label style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '13px', color: '#1f2937' }}>
                Assigned To
              </label>
              <button
                type="button"
                onClick={() => setOpenAssigneeDropdown(!openAssigneeDropdown)}
                style={{
                  width: '100%',
                  padding: '8px 12px',
                  borderRadius: '8px',
                  border: '1px solid #d1d5db',
                  fontSize: '13px',
                  textAlign: 'left',
                  background: '#fff',
                  color: '#1f2937',
                  cursor: 'pointer',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  transition: 'all 0.2s',
                }}
              >
                {getAssigneeName(selectedAssignee)}
                <span style={{ fontSize: '10px', marginLeft: '8px' }}>▼</span>
              </button>

              {openAssigneeDropdown && (
                <div
                  style={{
                    position: 'absolute',
                    top: '100%',
                    left: 0,
                    right: 0,
                    marginTop: '4px',
                    border: '1px solid #d1d5db',
                    borderRadius: '8px',
                    background: '#fff',
                    boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
                    zIndex: 1000,
                    maxHeight: '200px',
                    overflowY: 'auto',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedAssignee(null);
                      setOpenAssigneeDropdown(false);
                    }}
                    style={{
                      display: 'block',
                      width: '100%',
                      padding: '8px 12px',
                      textAlign: 'left',
                      background: selectedAssignee === null ? '#dbeafe' : 'transparent',
                      border: 'none',
                      color: '#1f2937',
                      fontSize: '13px',
                      cursor: 'pointer',
                      transition: 'all 0.2s',
                    }}
                  >
                    -- None --
                  </button>
                  {projectMembers.map((member) => (
                    <button
                      key={member.id}
                      type="button"
                      onClick={() => {
                        setSelectedAssignee(member.id);
                        setOpenAssigneeDropdown(false);
                      }}
                      style={{
                        display: 'block',
                        width: '100%',
                        padding: '8px 12px',
                        textAlign: 'left',
                        background: selectedAssignee === member.id ? '#dbeafe' : 'transparent',
                        border: 'none',
                        color: '#1f2937',
                        fontSize: '13px',
                        cursor: 'pointer',
                        transition: 'all 0.2s',
                      }}
                    >
                      {member.full_name}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Due Date */}
            <div>
              <label style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '13px', color: '#1f2937' }}>
                Due Date
              </label>
              <input
                type="date"
                value={formData.due_date}
                onChange={(e) => setFormData({ ...formData, due_date: e.target.value })}
                style={{
                  width: '100%',
                  padding: '8px 12px',
                  borderRadius: '8px',
                  border: '1px solid #d1d5db',
                  fontSize: '13px',
                  boxSizing: 'border-box',
                }}
              />
            </div>

            {/* Task - Dropdown Button */}
            <div style={{ position: 'relative' }}>
              <label style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '13px', color: '#1f2937' }}>
                Task (Link to task)
              </label>
              <button
                type="button"
                onClick={() => setOpenTaskDropdown(!openTaskDropdown)}
                style={{
                  width: '100%',
                  padding: '8px 12px',
                  borderRadius: '8px',
                  border: '1px solid #d1d5db',
                  fontSize: '13px',
                  textAlign: 'left',
                  background: '#fff',
                  color: '#1f2937',
                  cursor: 'pointer',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  transition: 'all 0.2s',
                }}
              >
                {getTaskName(selectedTask)}
                <span style={{ fontSize: '10px', marginLeft: '8px' }}>▼</span>
              </button>

              {openTaskDropdown && (
                <div
                  style={{
                    position: 'absolute',
                    top: '100%',
                    left: 0,
                    right: 0,
                    marginTop: '4px',
                    border: '1px solid #d1d5db',
                    borderRadius: '8px',
                    background: '#fff',
                    boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
                    zIndex: 1000,
                    maxHeight: '200px',
                    overflowY: 'auto',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedTask(null);
                      setOpenTaskDropdown(false);
                    }}
                    style={{
                      display: 'block',
                      width: '100%',
                      padding: '8px 12px',
                      textAlign: 'left',
                      background: selectedTask === null ? '#dbeafe' : 'transparent',
                      border: 'none',
                      color: '#1f2937',
                      fontSize: '13px',
                      cursor: 'pointer',
                      transition: 'all 0.2s',
                    }}
                  >
                    -- None (optional) --
                  </button>
                  {tasks.map((task) => (
                    <button
                      key={task.id}
                      type="button"
                      onClick={() => {
                        setSelectedTask(task.id);
                        setOpenTaskDropdown(false);
                      }}
                      style={{
                        display: 'block',
                        width: '100%',
                        padding: '8px 12px',
                        textAlign: 'left',
                        background: selectedTask === task.id ? '#dbeafe' : 'transparent',
                        border: 'none',
                        color: '#1f2937',
                        fontSize: '13px',
                        cursor: 'pointer',
                        transition: 'all 0.2s',
                      }}
                    >
                      Task #{task.id}: {task.title}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </form>
        </div>

        <div className="gitlab-issues-modal-footer">
          <button
            className="gitlab-issues-modal-btn"
            onClick={handleClose}
            style={{
              background: '#f3f4f6',
              border: '1px solid #d1d5db',
              color: '#1f2937',
              cursor: 'pointer',
              borderRadius: '8px',
            }}
          >
            Cancel
          </button>
          <button
            onClick={handleSubmit}
            style={{
              padding: '7px 14px',
              border: 'none',
              borderRadius: '8px',
              fontSize: '13px',
              fontWeight: 600,
              cursor: 'pointer',
              background: '#3b82f6',
              color: '#fff',
              transition: 'all 0.15s ease',
            }}
          >
            {mode === 'create' ? 'Create Issue' : 'Update Issue'}
          </button>
        </div>
      </div>
    </div>
  );
}
