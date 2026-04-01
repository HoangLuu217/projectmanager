
import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { projectService, type Project } from '../services/project.service';
import { gitlabService, type GitlabIssue } from '../services/gitlab.service';
import { taskService } from '../services/task.service';
import '../styles/index.css';

export default function GitlabIssuePage() {
  const { projectId: projectIdParam } = useParams();
  const projectId = Number(projectIdParam);

  const [project, setProject] = useState<Project | null>(null);
  const [myPermissions, setMyPermissions] = useState<string[]>([]);
  const [checkingAccess, setCheckingAccess] = useState(true);
  const [accessDeniedMessage, setAccessDeniedMessage] = useState<string | null>(null);

  const [issues, setIssues] = useState<GitlabIssue[]>([]);
  const [filteredIssues, setFilteredIssues] = useState<GitlabIssue[]>([]);
  const [selectedIssue, setSelectedIssue] = useState<GitlabIssue | null>(null);

  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncingMock, setSyncingMock] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<'ALL' | 'OPENED' | 'CLOSED' | 'REOPENED'>('ALL');
  const [priorityFilter, setPriorityFilter] = useState<'ALL' | 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW'>('ALL');

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [tasks, setTasks] = useState<Array<{ id: number; title: string }>>([]);
  const [deleteConfirm, setDeleteConfirm] = useState<{ show: boolean; issueId: number | null } | null>(null);
  const [createFormData, setCreateFormData] = useState({
    title: '',
    description: '',
    labels: '',
    assignee_id: '',
    task_id: '',
    due_date: '',
  });

  const [projectMembers, setProjectMembers] = useState<Array<{ id: number; full_name: string }>>([]);

  const skipPermissionChecks = import.meta.env.DEV && import.meta.env.VITE_SKIP_GITLAB_PERMISSION_CHECK !== 'false';
  const effectiveProjectId = projectId;  // Luôn dùng projectId từ URL params
  const canManage = skipPermissionChecks || myPermissions.includes('MANAGE_PERMISSIONS');

  useEffect(() => {
    void initializePage();
  }, [projectId, effectiveProjectId]);

  const initializePage = async () => {
    if (!Number.isFinite(effectiveProjectId)) {
      setCheckingAccess(false);
      setAccessDeniedMessage('ID dự án không hợp lệ. Vui lòng kiểm tra lại đường dẫn.');
      return;
    }

    try {
      setCheckingAccess(true);
      setAccessDeniedMessage(null);
      setError(null);
      setNotice(null);

      const projects = await projectService.getProjects();
      const targetProject = projects.find((item) => item.id === effectiveProjectId) ?? null;
      setProject(targetProject);

      if (targetProject) {
        const permissions = await projectService.getMyPermissions(effectiveProjectId);
        setMyPermissions(permissions ?? []);
        
        // Load project members for assignee dropdown
        const members = await projectService.getProjectMembers(effectiveProjectId);
        if (Array.isArray(members)) {
          setProjectMembers(members.map((m: any) => ({ id: m.user_id || m.id, full_name: m.user?.full_name || m.full_name || 'Unknown' })));
        }

        // Load project tasks for task dropdown
        try {
          const tasksRes = await taskService.getByProject(effectiveProjectId);
          const taskArray = Array.isArray(tasksRes.data) ? tasksRes.data : [];
          setTasks(taskArray.map((t: any) => ({ id: t.id, title: t.title })));
        } catch (err) {
          console.error('Failed to load tasks:', err);
          // Set empty array on error so form still works
          setTasks([]);
        }
      }

      setCheckingAccess(false);
      await loadIssues();
    } catch (err) {
      setCheckingAccess(false);
      setAccessDeniedMessage(err instanceof Error ? err.message : 'Không thể tải dữ liệu dự án');
    }
  };

  const loadIssues = async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await gitlabService.getIssues(effectiveProjectId);
      setIssues(data);
      applyFilters(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi khi tải issues');
    } finally {
      setLoading(false);
    }
  };

  const applyFilters = (issuesToFilter: GitlabIssue[]) => {
    let filtered = issuesToFilter;

    if (statusFilter !== 'ALL') {
      filtered = filtered.filter((i) => i.status === statusFilter);
    }

    if (priorityFilter !== 'ALL') {
      filtered = filtered.filter((i) => i.priority === priorityFilter);
    }

    setFilteredIssues(filtered);
  };

  useEffect(() => {
    applyFilters(issues);
  }, [statusFilter, priorityFilter, issues]);

  const handleSyncIssues = async () => {
    try {
      setSyncing(true);
      setError(null);
      const result = await gitlabService.syncIssues(effectiveProjectId);
      setNotice(`Đã đồng bộ ${result.count ?? 0} issues mới`);
      await loadIssues();
      setTimeout(() => setNotice(null), 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi khi đồng bộ issues');
    } finally {
      setSyncing(false);
    }
  };

  const handleSyncIssuesMock = async () => {
    try {
      setSyncingMock(true);
      setError(null);
      const result = await gitlabService.syncIssuesMock(effectiveProjectId);
      setNotice(`✨ Đã tạo ${result.count ?? 0} sample issues cho testing`);
      await loadIssues();
      setTimeout(() => setNotice(null), 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi khi tạo sample issues');
    } finally {
      setSyncingMock(false);
    }
  };

  const handleSelectIssue = (issue: GitlabIssue) => {
    setSelectedIssue(issue);
  };

  const handleCloseIssue = async (issue: GitlabIssue) => {
    try {
      const updated = await gitlabService.closeIssue(effectiveProjectId, issue.id);
      setIssues((prev) =>
        prev.map((i) => (i.id === issue.id ? updated : i))
      );
      setSelectedIssue(updated);
      setNotice('Đã đóng issue');
      setTimeout(() => setNotice(null), 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi khi đóng issue');
    }
  };

  const handleReopenIssue = async (issue: GitlabIssue) => {
    try {
      const updated = await gitlabService.reopenIssue(effectiveProjectId, issue.id);
      setIssues((prev) =>
        prev.map((i) => (i.id === issue.id ? updated : i))
      );
      setSelectedIssue(updated);
      setNotice('Đã mở lại issue');
      setTimeout(() => setNotice(null), 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi khi mở lại issue');
    }
  };

  const handleDeleteIssue = async (issue: GitlabIssue) => {
    setDeleteConfirm({ show: true, issueId: issue.id });
  };

  const confirmDeleteIssue = async () => {
    if (!deleteConfirm?.issueId) return;

    try {
      await gitlabService.deleteIssue(effectiveProjectId, deleteConfirm.issueId);
      setIssues((prev) => prev.filter((i) => i.id !== deleteConfirm.issueId));
      setSelectedIssue(null);
      setDeleteConfirm(null);
      setNotice('Đã xóa issue');
      setTimeout(() => setNotice(null), 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi khi xóa issue');
      setDeleteConfirm(null);
    }
  };

  const handleCreateIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createFormData.title.trim()) {
      setError('Tiêu đề issue là bắt buộc');
      return;
    }

    try {
      setError(null);
      const labels = createFormData.labels
        .split(',')
        .map((l) => l.trim())
        .filter(Boolean) ?? undefined;

      const newIssue = await gitlabService.createIssue(effectiveProjectId, {
        title: createFormData.title,
        description: createFormData.description || undefined,
        labels,
        assignee_id: createFormData.assignee_id ? Number(createFormData.assignee_id) : null,
        task_id: createFormData.task_id ? Number(createFormData.task_id) : null,
        due_date: createFormData.due_date || null,
      });

      setIssues((prev) => [newIssue, ...prev]);
      setCreateFormData({ title: '', description: '', labels: '', assignee_id: '', task_id: '', due_date: '' });
      setShowCreateForm(false);
      setNotice('Đã tạo issue mới');
      setTimeout(() => setNotice(null), 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi khi tạo issue');
    }
  };

  if (checkingAccess) {
    return <div className="gitlab-issues-loading">Đang kiểm tra quyền truy cập...</div>;
  }

  if (accessDeniedMessage) {
    return <div className="gitlab-issues-error">{accessDeniedMessage}</div>;
  }

  return (
    <div className="gitlab-issues-container">
      <div className="gitlab-issues-header">
        <h1>GitLab Issues</h1>
        {project && <p className="gitlab-issues-project-name">{project.name}</p>}
      </div>

      {error && <div className="gitlab-issues-alert gitlab-issues-alert-error">{error}</div>}
      {notice && <div className="gitlab-issues-alert gitlab-issues-alert-success">{notice}</div>}

      <div className="gitlab-issues-toolbar">
        <button
          className="gitlab-issues-btn gitlab-issues-btn-primary"
          onClick={handleSyncIssues}
          disabled={syncing}
        >
          {syncing ? 'Đang đồng bộ...' : '🔄 Sync from GitLab'}
        </button>
        <button
          className="gitlab-issues-btn gitlab-issues-btn-info"
          onClick={handleSyncIssuesMock}
          disabled={syncingMock}
          title="Tạo sample data để test (không cần GitLab API)"
        >
          {syncingMock ? 'Đang tạo...' : '✨ Load Demo Issues'}
        </button>
        {canManage && (
          <button
            className="gitlab-issues-btn gitlab-issues-btn-success"
            onClick={() => setShowCreateForm(!showCreateForm)}
          >
            {showCreateForm ? 'Hủy' : '+ Tạo Issue Mới'}
          </button>
        )}
      </div>

      {showCreateForm && canManage && (
        <form className="gitlab-issues-create-form" onSubmit={handleCreateIssue}>
          <div className="gitlab-issues-form-group">
            <label>Tiêu đề *</label>
            <input
              type="text"
              value={createFormData.title}
              onChange={(e) => setCreateFormData({ ...createFormData, title: e.target.value })}
              placeholder="Nhập tiêu đề issue"
              required
            />
          </div>

          <div className="gitlab-issues-form-group">
            <label>Mô tả</label>
            <textarea
              value={createFormData.description}
              onChange={(e) => setCreateFormData({ ...createFormData, description: e.target.value })}
              placeholder="Nhập mô tả chi tiết (tùy chọn)"
              rows={4}
            />
          </div>

          <div className="gitlab-issues-form-group">
            <label>Labels (cách nhau bởi dấu phẩy)</label>
            <input
              type="text"
              value={createFormData.labels}
              onChange={(e) => setCreateFormData({ ...createFormData, labels: e.target.value })}
              placeholder="VD: bug, high, urgent"
            />
          </div>

          <div className="gitlab-issues-form-group">
            <label>Gán cho (Assigned to)</label>
            <select
              value={createFormData.assignee_id}
              onChange={(e) => setCreateFormData({ ...createFormData, assignee_id: e.target.value })}
            >
              <option value="">-- Chọn thành viên --</option>
              {projectMembers.map((member) => (
                <option key={member.id} value={member.id}>
                  {member.full_name}
                </option>
              ))}
            </select>
          </div>

          <div className="gitlab-issues-form-group">
            <label>Hạn chót (Due date)</label>
            <input
              type="date"
              value={createFormData.due_date}
              onChange={(e) => setCreateFormData({ ...createFormData, due_date: e.target.value })}
            />
          </div>

          <div className="gitlab-issues-form-group">
            <label>Task (Liên kết tới task)</label>
            <select
              value={createFormData.task_id}
              onChange={(e) => setCreateFormData({ ...createFormData, task_id: e.target.value })}
            >
              <option value="">-- Chọn task (nếu có) --</option>
              {tasks.map((task) => (
                <option key={task.id} value={String(task.id)}>
                  Task #{task.id}: {task.title}
                </option>
              ))}
            </select>
          </div>

          <button type="submit" className="gitlab-issues-btn gitlab-issues-btn-primary">
            Tạo Issue
          </button>
        </form>
      )}

      <div className="gitlab-issues-filters">
        <div className="gitlab-issues-filter-group">
          <label>Trạng thái:</label>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as any)}>
            <option value="ALL">Tất cả</option>
            <option value="OPENED">Mở</option>
            <option value="CLOSED">Đã đóng</option>
            <option value="REOPENED">Mở lại</option>
          </select>
        </div>

        <div className="gitlab-issues-filter-group">
          <label>Ưu tiên:</label>
          <select value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value as any)}>
            <option value="ALL">Tất cả</option>
            <option value="CRITICAL">Nghiêm trọng</option>
            <option value="HIGH">Cao</option>
            <option value="MEDIUM">Trung bình</option>
            <option value="LOW">Thấp</option>
          </select>
        </div>

        <span className="gitlab-issues-count">
          {loading ? 'Đang tải...' : `${filteredIssues.length} kết quả`}
        </span>
      </div>

      <div className="gitlab-issues-content">
        <div className="gitlab-issues-list">
          {filteredIssues.length === 0 ? (
            <div className="gitlab-issues-empty">
              {loading ? (
                <div>
                  <div>⏳ Đang tải danh sách issues...</div>
                </div>
              ) : (
                <div className="gitlab-issues-empty-guide">
                  <div style={{ fontSize: '48px', marginBottom: '12px' }}>📋</div>
                  <h3>Không có issues nào</h3>
                  <p>Bước 1: Nhấn "<strong>✨ Load Demo Issues</strong>" để tạo sample data</p>
                  <p style={{ marginTop: '8px' }}>Bước 2: Hoặc nhấn "<strong>🔄 Sync from GitLab</strong>" để kéo từ GitLab thực</p>
                  <p style={{ marginTop: '12px', fontSize: '12px', color: '#999' }}>
                    Demo issues sẽ giúp bạn thấy rõ tất cả tính năng: lọc, tạo, đóng, mở lại...
                  </p>
                </div>
              )}
            </div>
          ) : (
            filteredIssues.map((issue) => (
              <div
                key={issue.id}
                className={`gitlab-issues-item ${selectedIssue?.id === issue.id ? 'active' : ''}`}
                onClick={() => handleSelectIssue(issue)}
              >
                <div className="gitlab-issues-item-header">
                  <h3>{issue.title}</h3>
                  <span className={`gitlab-issues-badge gitlab-issues-badge-${issue.status.toLowerCase()}`}>
                    {issue.status === 'OPENED' && 'Mở'}
                    {issue.status === 'CLOSED' && 'Đã đóng'}
                    {issue.status === 'REOPENED' && 'Mở lại'}
                  </span>
                </div>

                <div className="gitlab-issues-item-meta">
                  <span className={`gitlab-issues-priority gitlab-issues-priority-${issue.priority.toLowerCase()}`}>
                    {issue.priority}
                  </span>
                  <span className="gitlab-issues-date">{new Date(issue.created_at).toLocaleDateString('vi-VN')}</span>
                </div>

                {issue.labels && issue.labels.length > 0 && (
                  <div className="gitlab-issues-item-labels">
                    {issue.labels.map((label) => (
                      <span key={label} className="gitlab-issues-label">
                        {label}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))
          )}
        </div>

        <div className="gitlab-issues-detail">
          {selectedIssue ? (
            <>
              <h2>{selectedIssue.title}</h2>

              <div className="gitlab-issues-detail-info">
                <div className="gitlab-issues-detail-row">
                  <span className="gitlab-issues-detail-label">Trạng thái:</span>
                  <span className={`gitlab-issues-badge gitlab-issues-badge-${selectedIssue.status.toLowerCase()}`}>
                    {selectedIssue.status === 'OPENED' && 'Mở'}
                    {selectedIssue.status === 'CLOSED' && 'Đã đóng'}
                    {selectedIssue.status === 'REOPENED' && 'Mở lại'}
                  </span>
                </div>

                <div className="gitlab-issues-detail-row">
                  <span className="gitlab-issues-detail-label">Ưu tiên:</span>
                  <span className={`gitlab-issues-priority gitlab-issues-priority-${selectedIssue.priority.toLowerCase()}`}>
                    {selectedIssue.priority}
                  </span>
                </div>

                <div className="gitlab-issues-detail-row">
                  <span className="gitlab-issues-detail-label">Tạo ngày:</span>
                  <span>{new Date(selectedIssue.created_at).toLocaleDateString('vi-VN', { hour: '2-digit', minute: '2-digit' })}</span>
                </div>

                {selectedIssue.closed_at && (
                  <div className="gitlab-issues-detail-row">
                    <span className="gitlab-issues-detail-label">Đóng ngày:</span>
                    <span>{new Date(selectedIssue.closed_at).toLocaleDateString('vi-VN', { hour: '2-digit', minute: '2-digit' })}</span>
                  </div>
                )}

                {selectedIssue.labels && selectedIssue.labels.length > 0 && (
                  <div className="gitlab-issues-detail-row">
                    <span className="gitlab-issues-detail-label">Labels:</span>
                    <div className="gitlab-issues-item-labels">
                      {selectedIssue.labels.map((label) => (
                        <span key={label} className="gitlab-issues-label">
                          {label}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {selectedIssue.assignee_id && (
                  <div className="gitlab-issues-detail-row">
                    <span className="gitlab-issues-detail-label">Gán cho:</span>
                    <span>{selectedIssue.assignee?.full_name || `User #${selectedIssue.assignee_id}`}</span>
                  </div>
                )}

                {selectedIssue.task_id && (
                  <div className="gitlab-issues-detail-row">
                    <span className="gitlab-issues-detail-label">Task ID:</span>
                    <span className="gitlab-issues-task-link">#{selectedIssue.task_id}</span>
                  </div>
                )}

                {selectedIssue.due_date && (
                  <div className="gitlab-issues-detail-row">
                    <span className="gitlab-issues-detail-label">Hạn chót:</span>
                    <span>{new Date(selectedIssue.due_date).toLocaleDateString('vi-VN')}</span>
                  </div>
                )}
              </div>

              {selectedIssue.description && (
                <div className="gitlab-issues-detail-description">
                  <h3>Mô tả</h3>
                  <p>{selectedIssue.description}</p>
                </div>
              )}

              {canManage && (
                <div className="gitlab-issues-detail-actions">
                  {selectedIssue.status !== 'CLOSED' ? (
                    <button
                      className="gitlab-issues-btn gitlab-issues-btn-danger"
                      onClick={() => handleCloseIssue(selectedIssue)}
                    >
                      Đóng Issue
                    </button>
                  ) : (
                    <button
                      className="gitlab-issues-btn gitlab-issues-btn-warning"
                      onClick={() => handleReopenIssue(selectedIssue)}
                    >
                      Mở Lại Issue
                    </button>
                  )}
                  <button
                    className="gitlab-issues-btn gitlab-issues-btn-delete"
                    onClick={() => handleDeleteIssue(selectedIssue)}
                  >
                    🗑️ Xóa Issue
                  </button>
                </div>
              )}

              {selectedIssue.gitlab_web_url && (
                <div className="gitlab-issues-detail-link">
                  <a href={selectedIssue.gitlab_web_url} target="_blank" rel="noopener noreferrer">
                    Xem trên GitLab →
                  </a>
                </div>
              )}
            </>
          ) : (
            <div className="gitlab-issues-detail-empty">Chọn một issue để xem chi tiết</div>
          )}
        </div>
      </div>

      {/* Custom Delete Confirmation Modal */}
      {deleteConfirm?.show && (
        <div className="gitlab-issues-modal-overlay">
          <div className="gitlab-issues-modal-dialog">
            <div className="gitlab-issues-modal-header">
              <h2>Xác Nhận Xóa Issue</h2>
            </div>
            <div className="gitlab-issues-modal-body">
              <p>Bạn chắc chắn muốn xóa issue này?</p>
              <p style={{ color: '#666', fontSize: '14px', marginTop: '8px' }}>
                Hành động này không thể hoàn tác.
              </p>
            </div>
            <div className="gitlab-issues-modal-footer">
              <button
                className="gitlab-issues-modal-btn gitlab-issues-modal-btn-cancel"
                onClick={() => setDeleteConfirm(null)}
              >
                Hủy
              </button>
              <button
                className="gitlab-issues-modal-btn gitlab-issues-modal-btn-confirm"
                onClick={confirmDeleteIssue}
              >
                Xóa
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
