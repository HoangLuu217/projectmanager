import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { userService, type AdminUserItem, type SystemUserRole } from '../../services/user.service';
import { resolveAvatarUrl, getAvatarInitials } from '../../utils/avatar';
import { Modal } from '../../components/ui/Modal';

type NameSort = 'name_asc' | 'name_desc';
type RoleFilter = 'all' | SystemUserRole;
type StatusFilter = 'all' | 'active' | 'disabled' | 'pending';
type BulkAction = 'activate' | 'deactivate' | 'change_role';

type ConfirmDialog = {
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm: () => Promise<void>;
};

const toRelativeTime = (value?: string | null) => {
  if (!value) {
    return 'Never logged in';
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return '—';
  }

  const diffMs = date.getTime() - Date.now();
  const absMinutes = Math.round(Math.abs(diffMs) / 60000);
  const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

  if (absMinutes < 60) {
    const minutes = Math.max(1, Math.round(diffMs / 60000));
    return rtf.format(minutes, 'minute');
  }

  const absHours = Math.round(absMinutes / 60);
  if (absHours < 24) {
    const hours = Math.round(diffMs / 3600000);
    return rtf.format(hours, 'hour');
  }

  const absDays = Math.round(absHours / 24);
  if (absDays < 30) {
    const days = Math.round(diffMs / 86400000);
    return rtf.format(days, 'day');
  }

  const absMonths = Math.round(absDays / 30);
  if (absMonths < 12) {
    const months = Math.round(diffMs / (30 * 86400000));
    return rtf.format(months, 'month');
  }

  const years = Math.round(diffMs / (365 * 86400000));
  return rtf.format(years, 'year');
};

const getUserDisplayStatus = (user: AdminUserItem): 'active' | 'disabled' | 'pending' => {
  if (!user.is_active) {
    return 'disabled';
  }

  if (!user.last_login_at) {
    return 'pending';
  }

  return 'active';
};

export const AdminUsersPage = () => {
  const [users, setUsers] = useState<AdminUserItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [updatingUserIds, setUpdatingUserIds] = useState<number[]>([]);
  const [currentUserId, setCurrentUserId] = useState<number | null>(null);
  const [nameSort, setNameSort] = useState<NameSort>('name_asc');
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [selectedUserIds, setSelectedUserIds] = useState<number[]>([]);
  const [bulkAction, setBulkAction] = useState<BulkAction>('activate');
  const [bulkRole, setBulkRole] = useState<SystemUserRole>('member');
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialog | null>(null);
  const [expandedRoleUserId, setExpandedRoleUserId] = useState<number | null>(null);
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const navigate = useNavigate();

  const setUpdatingState = (userIds: number[], isUpdating: boolean) => {
    setUpdatingUserIds((prev) => {
      if (isUpdating) {
        return Array.from(new Set([...prev, ...userIds]));
      }
      return prev.filter((id) => !userIds.includes(id));
    });
  };

  const mergeUserPatch = (userId: number, patch: Partial<AdminUserItem>) => {
    setUsers((prev) => prev.map((user) => (user.id === userId ? { ...user, ...patch } : user)));
  };

  const loadUsers = async (searchValue?: string) => {
    try {
      setError(null);
      setLoading(true);
      const data = await userService.getAdminUsers(searchValue, 150);
      setUsers(data);
      setSelectedUserIds([]);
    } catch (err: any) {
      const message = err?.response?.data?.message || 'Failed to load users';
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadUsers();

    void userService
      .getCurrentUser()
      .then((me) => setCurrentUserId(me.id))
      .catch(() => setCurrentUserId(null));
  }, []);

  const handleRoleChange = async (userId: number, role: SystemUserRole) => {
    try {
      setUpdatingState([userId], true);
      const updated = await userService.updateAdminUserRole(userId, role);
      mergeUserPatch(userId, updated);
      toast.success('User role updated');
    } catch (err: any) {
      const message = err?.response?.data?.message || 'Failed to update role';
      setError(message);
      toast.error(message);
    } finally {
      setUpdatingState([userId], false);
    }
  };

  const performStatusChange = async (userId: number, isActive: boolean) => {
    try {
      setUpdatingState([userId], true);
      const updated = await userService.updateAdminUserStatus(userId, isActive);
      mergeUserPatch(userId, updated);
      toast.success(isActive ? 'User activated' : 'User deactivated');
    } catch (err: any) {
      const message = err?.response?.data?.message || 'Failed to update status';
      setError(message);
      toast.error(message);
    } finally {
      setUpdatingState([userId], false);
    }
  };

  const summary = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const weekAgo = new Date(now);
    weekAgo.setDate(weekAgo.getDate() - 7);

    const total = users.length;
    const active = users.filter((user) => user.is_active).length;
    const admins = users.filter((user) => user.role === 'admin').length;
    const activeToday = users.filter((user) => user.is_active && new Date(user.created_at) >= startOfToday).length;
    const newThisWeek = users.filter((user) => new Date(user.created_at) >= weekAgo).length;

    return { total, active, admins, activeToday, newThisWeek };
  }, [users]);

  const displayUsers = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();

    const filtered = users.filter((user) => {
      if (normalizedQuery) {
        const name = (user.full_name || '').toLowerCase();
        const email = user.email.toLowerCase();
        if (!name.includes(normalizedQuery) && !email.includes(normalizedQuery)) {
          return false;
        }
      }

      if (roleFilter !== 'all' && user.role !== roleFilter) {
        return false;
      }

      const userStatus = getUserDisplayStatus(user);
      if (statusFilter !== 'all' && userStatus !== statusFilter) {
        return false;
      }

      return true;
    });

    return filtered.sort((a, b) => {
      const aName = (a.full_name || a.email).trim().toLowerCase();
      const bName = (b.full_name || b.email).trim().toLowerCase();
      const baseCompare = aName.localeCompare(bName, 'en', { sensitivity: 'base' });
      return nameSort === 'name_asc' ? baseCompare : -baseCompare;
    });
  }, [users, query, roleFilter, statusFilter, nameSort]);

  const searchSuggestions = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    if (normalizedQuery.length < 1) {
      return [];
    }

    return users
      .filter((user) => {
        const name = (user.full_name || '').toLowerCase();
        const email = user.email.toLowerCase();
        return name.includes(normalizedQuery) || email.includes(normalizedQuery);
      })
      .slice(0, 8);
  }, [users, query]);

  const selectableUsers = useMemo(
    () => displayUsers.filter((user) => user.id !== currentUserId),
    [displayUsers, currentUserId],
  );

  const allSelectableChecked = selectableUsers.length > 0
    && selectableUsers.every((user) => selectedUserIds.includes(user.id));

  const toggleSelectAll = () => {
    if (allSelectableChecked) {
      setSelectedUserIds([]);
      return;
    }

    setSelectedUserIds(selectableUsers.map((user) => user.id));
  };

  const toggleSelectOne = (userId: number) => {
    setSelectedUserIds((prev) => (prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]));
  };

  const handleBulkRoleChange = async () => {
    if (selectedUserIds.length === 0) {
      toast.error('Select at least one user');
      return;
    }

    const targetIds = selectedUserIds.filter((id) => id !== currentUserId);
    if (targetIds.length === 0) {
      toast.error('No eligible users selected');
      return;
    }

    setUpdatingState(targetIds, true);
    const results = await Promise.allSettled(
      targetIds.map(async (id) => {
        const updated = await userService.updateAdminUserRole(id, bulkRole);
        return { id, updated };
      }),
    );

    let successCount = 0;
    let failureCount = 0;
    results.forEach((result) => {
      if (result.status === 'fulfilled') {
        successCount += 1;
        mergeUserPatch(result.value.id, result.value.updated);
      } else {
        failureCount += 1;
      }
    });

    setUpdatingState(targetIds, false);
    if (successCount > 0) {
      toast.success(`Updated role for ${successCount} user(s)`);
    }
    if (failureCount > 0) {
      toast.error(`Failed to update ${failureCount} user(s)`);
    }
  };

  const executeBulkStatusChange = async (isActive: boolean) => {
    const targetIds = selectedUserIds.filter((id) => id !== currentUserId);
    if (targetIds.length === 0) {
      toast.error('No eligible users selected');
      return;
    }

    setUpdatingState(targetIds, true);
    const results = await Promise.allSettled(
      targetIds.map(async (id) => {
        const updated = await userService.updateAdminUserStatus(id, isActive);
        return { id, updated };
      }),
    );

    let successCount = 0;
    let failureCount = 0;
    results.forEach((result) => {
      if (result.status === 'fulfilled') {
        successCount += 1;
        mergeUserPatch(result.value.id, result.value.updated);
      } else {
        failureCount += 1;
      }
    });

    setUpdatingState(targetIds, false);
    if (successCount > 0) {
      toast.success(`${isActive ? 'Activated' : 'Deactivated'} ${successCount} user(s)`);
    }
    if (failureCount > 0) {
      toast.error(`Failed to update ${failureCount} user(s)`);
    }
  };

  const handleApplyBulkAction = () => {
    if (selectedUserIds.length === 0) {
      toast.error('Select at least one user');
      return;
    }

    if (bulkAction === 'change_role') {
      void handleBulkRoleChange();
      return;
    }

    const isActive = bulkAction === 'activate';
    setConfirmDialog({
      title: isActive ? 'Activate selected users' : 'Deactivate selected users',
      message: `This will ${isActive ? 'activate' : 'deactivate'} ${selectedUserIds.length} selected user(s).`,
      confirmLabel: isActive ? 'Activate' : 'Deactivate',
      onConfirm: async () => {
        await executeBulkStatusChange(isActive);
        setConfirmDialog(null);
      },
    });
  };

  const askConfirmSingleStatus = (user: AdminUserItem, nextIsActive: boolean) => {
    setConfirmDialog({
      title: nextIsActive ? 'Activate user' : 'Deactivate user',
      message: `${nextIsActive ? 'Activate' : 'Deactivate'} ${user.full_name || user.email}?`,
      confirmLabel: nextIsActive ? 'Activate' : 'Deactivate',
      onConfirm: async () => {
        await performStatusChange(user.id, nextIsActive);
        setConfirmDialog(null);
      },
    });
  };

  const openProfilePreview = (user: AdminUserItem) => {
    navigate(`/admin/users/${user.id}/profile`);
  };

  const handleSelectSuggestion = (user: AdminUserItem) => {
    setQuery(user.full_name || user.email);
    setIsSearchFocused(false);
  };

  const clearFilters = () => {
    setQuery('');
    setNameSort('name_asc');
    setRoleFilter('all');
    setStatusFilter('all');
  };

  return (
    <section className="admin-section-page admin-users-v2">
      <header className="admin-users-v2__header">
        <div className="admin-users-v2__heading">
          <h2>User Management</h2>
          <p>Control account access, monitor activity, and keep your workspace secure.</p>
        </div>
      </header>

      <div className="admin-section-page__cards admin-section-page__cards--compact admin-users-v2__stats">
        <article className="admin-section-page__card admin-users-v2__stat-card">
          <h3 className="admin-metric-label">Total Users</h3>
          <p className="admin-metric-value">{summary.total}</p>
        </article>
        <article className="admin-section-page__card admin-users-v2__stat-card">
          <h3 className="admin-metric-label">Active Users</h3>
          <p className="admin-metric-value">{summary.active}</p>
          <p className="admin-metric-sub">+{summary.activeToday} today</p>
        </article>
        <article className="admin-section-page__card admin-users-v2__stat-card">
          <h3 className="admin-metric-label">Admin Users</h3>
          <p className="admin-metric-value">{summary.admins}</p>
        </article>
        <article className="admin-section-page__card admin-users-v2__stat-card">
          <h3 className="admin-metric-label">New Users</h3>
          <p className="admin-metric-value">{summary.newThisWeek}</p>
          <p className="admin-metric-sub">This week</p>
        </article>
      </div>

      <div className="admin-users-v2__filter-bar" aria-label="User filters">
        <div className="admin-users-v2__search-wrap">
          <i className="bi bi-search" aria-hidden="true" />
          <input
            className="form-control admin-users-v2__search-input"
            placeholder="Search by name or email"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onFocus={() => setIsSearchFocused(true)}
            onBlur={() => window.setTimeout(() => setIsSearchFocused(false), 120)}
          />
          {isSearchFocused && query.trim().length >= 1 ? (
            <div className="admin-users-v2__search-suggest" role="listbox" aria-label="Search suggestions">
              {searchSuggestions.length > 0 ? (
                searchSuggestions.map((user) => {
                  const suggestionLabel = user.full_name || user.email;
                  return (
                    <button
                      key={user.id}
                      type="button"
                      className="admin-users-v2__search-suggest-item"
                      onMouseDown={() => handleSelectSuggestion(user)}
                    >
                      <strong>{suggestionLabel}</strong>
                      {suggestionLabel !== user.email ? <span>{user.email}</span> : null}
                    </button>
                  );
                })
              ) : (
                <div className="admin-users-v2__search-suggest-empty">No matching users</div>
              )}
            </div>
          ) : null}
        </div>
        <select
          className="form-select admin-users-v2__select"
          value={roleFilter}
          onChange={(event) => setRoleFilter(event.target.value as RoleFilter)}
        >
          <option value="all">All roles</option>
          <option value="admin">Admin</option>
          <option value="member">Member</option>
        </select>
        <select
          className="form-select admin-users-v2__select"
          value={statusFilter}
          onChange={(event) => setStatusFilter(event.target.value as StatusFilter)}
        >
          <option value="all">All statuses</option>
          <option value="active">Active</option>
          <option value="pending">Pending</option>
          <option value="disabled">Disabled</option>
        </select>
        <select
          className="form-select admin-users-v2__select"
          value={nameSort}
          onChange={(event) => setNameSort(event.target.value as NameSort)}
        >
          <option value="name_asc">Name A-Z</option>
          <option value="name_desc">Name Z-A</option>
        </select>
        <button className="btn btn-link admin-users-v2__ghost-action" type="button" onClick={clearFilters}>
          Clear
        </button>
      </div>

      <div className="admin-section-page__card admin-users-v2__list-shell">
        {!loading && displayUsers.length > 0 ? (
          <div className="admin-users-v2__toolbar">
            <label className="admin-bulk-toolbar__counter">
              <input
                type="checkbox"
                checked={allSelectableChecked}
                onChange={toggleSelectAll}
                aria-label="Select all users"
              />
              <span>Selected: <strong>{selectedUserIds.length}</strong></span>
            </label>
            <select
              className="form-select admin-users-v2__select"
              value={bulkAction}
              onChange={(event) => setBulkAction(event.target.value as BulkAction)}
            >
              <option value="activate">Activate</option>
              <option value="deactivate">Deactivate</option>
              <option value="change_role">Change role</option>
            </select>
            {bulkAction === 'change_role' ? (
              <select
                className="form-select admin-users-v2__select"
                value={bulkRole}
                onChange={(event) => setBulkRole(event.target.value as SystemUserRole)}
              >
                <option value="member">Member</option>
                <option value="admin">Admin</option>
              </select>
            ) : null}
            <button
              className="btn btn-primary admin-users-v2__bulk-submit"
              type="button"
              onClick={handleApplyBulkAction}
              disabled={selectedUserIds.length === 0 || updatingUserIds.length > 0}
            >
              Apply bulk action
            </button>
            <span className="admin-users-v2__meta">Showing {displayUsers.length} / {users.length}</span>
          </div>
        ) : null}

        {error ? <p className="text-danger mb-3">{error}</p> : null}

        {loading ? (
          <div className="admin-users-v2__rows">
            {Array.from({ length: 6 }, (_, idx) => (
              <div className="admin-users-v2__row-card" key={`skeleton-${idx}`}>
                <div className="admin-skeleton admin-skeleton--checkbox" />
                <div>
                  <div className="admin-skeleton admin-skeleton--user" />
                  <div className="admin-skeleton admin-skeleton--text" />
                </div>
                <div className="admin-skeleton admin-skeleton--text" />
                <div className="admin-skeleton admin-skeleton--button" />
              </div>
            ))}
          </div>
        ) : null}

        {!loading ? (
          <div className="admin-users-v2__rows">
            {displayUsers.map((user) => {
              const isUpdating = updatingUserIds.includes(user.id);
              const isCurrentUser = currentUserId === user.id;
              const projectMemberships = user.project_memberships ?? [];
              const avatarUrl = resolveAvatarUrl(user.avatar_url);
              const displayName = user.full_name || user.email;
              const userStatus = getUserDisplayStatus(user);
              const statusLabel = userStatus === 'disabled' ? 'Disabled' : userStatus === 'pending' ? 'Pending' : 'Active';
              const isRoleExpanded = expandedRoleUserId === user.id;
              const hasLastLogin = Boolean(user.last_login_at);

              return (
                <article className="admin-users-v2__row-wrap" key={user.id}>
                  <div className="admin-users-v2__row-card">
                    <label className="admin-users-v2__checkbox-wrap">
                      <input
                        type="checkbox"
                        checked={selectedUserIds.includes(user.id)}
                        onChange={() => toggleSelectOne(user.id)}
                        disabled={isCurrentUser}
                        aria-label={`Select ${displayName}`}
                      />
                    </label>

                    <Link to={`/admin/users/${user.id}/profile`} className="admin-users-v2__identity">
                      {avatarUrl ? (
                        <img className="admin-user-avatar" src={avatarUrl} alt={displayName} />
                      ) : (
                        <div className="admin-user-avatar admin-user-avatar--fallback" title={displayName}>
                          {getAvatarInitials(displayName)}
                        </div>
                      )}
                      <div className="admin-users-v2__identity-text">
                        <strong>{displayName}</strong>
                        <span>{user.email}</span>
                      </div>
                    </Link>

                    <div className="admin-users-v2__middle">
                      <div className="admin-users-v2__project-row">
                        <span className="admin-users-v2__meta-badge admin-users-v2__meta-badge--neutral admin-users-v2__projects-count-badge">
                          {user.project_count} {user.project_count === 1 ? 'Project' : 'Projects'}
                        </span>
                        <span className="admin-users-v2__meta-badge admin-users-v2__meta-badge--neutral">
                          {user.role === 'admin' ? 'Admin' : 'Member'}
                        </span>
                        <span className={`admin-users-v2__meta-badge admin-users-v2__meta-badge--status admin-users-v2__meta-badge--${userStatus}`}>
                          {statusLabel}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      className="btn btn-link admin-users-v2__role-view admin-users-v2__role-view-col"
                      onClick={() => setExpandedRoleUserId((prev) => (prev === user.id ? null : user.id))}
                      aria-expanded={isRoleExpanded}
                      aria-label={isRoleExpanded ? `Collapse roles for ${displayName}` : `Expand roles for ${displayName}`}
                      title={isRoleExpanded ? 'Hide roles' : 'View roles'}
                    >
                      <span className="admin-users-v2__role-view-label">{isRoleExpanded ? 'Hide details' : 'View details'}</span>
                      <span aria-hidden="true">{isRoleExpanded ? '⌃' : '⌄'}</span>
                    </button>

                    <div className="admin-users-v2__role-select-col">
                      <span className="admin-users-v2__role-select-display" aria-hidden="true">
                        {user.role === 'admin' ? 'Admin' : 'Member'}
                        <i className="bi bi-chevron-down" aria-hidden="true" />
                      </span>
                      <select
                        className="form-select admin-users-v2__select admin-users-v2__role-select admin-users-v2__role-select-control"
                        value={user.role}
                        onChange={(event) => void handleRoleChange(user.id, event.target.value as SystemUserRole)}
                        disabled={isUpdating || isCurrentUser}
                        aria-label={`Change role for ${displayName}`}
                      >
                        <option value="member">Member</option>
                        <option value="admin">Admin</option>
                      </select>
                    </div>

                    <div className="admin-users-v2__last-login admin-users-v2__last-login-col">
                      <span className="admin-users-v2__muted">Last login</span>
                      <strong className={!hasLastLogin ? 'admin-users-v2__last-login-empty' : undefined}>
                        {toRelativeTime(user.last_login_at)}
                      </strong>
                    </div>

                    <details className="admin-users-v2__menu admin-users-v2__menu-col">
                      <summary className="admin-users-v2__menu-trigger" aria-label="User actions">
                        <i className="bi bi-three-dots" aria-hidden="true" />
                      </summary>
                      <div className="admin-users-v2__menu-content" role="menu" aria-label="User actions menu">
                        <button
                          type="button"
                          disabled={isUpdating || isCurrentUser}
                          onClick={() => askConfirmSingleStatus(user, !user.is_active)}
                        >
                          {user.is_active ? 'Deactivate user' : 'Activate user'}
                        </button>
                        <button type="button" onClick={() => openProfilePreview(user)}>
                          View profile
                        </button>
                      </div>
                    </details>
                  </div>

                  <div
                    className={`admin-users-v2__roles-expanded${isRoleExpanded ? ' is-open' : ''}`}
                    role="region"
                    aria-label={`Roles for ${displayName}`}
                    aria-hidden={!isRoleExpanded}
                  >
                      <div className="admin-users-v2__roles-header">
                        <span className="admin-users-v2__muted">System role</span>
                        <span className="status-pill">{user.role === 'admin' ? 'Admin' : 'Member'}</span>
                      </div>
                      {projectMemberships.length > 0 ? (
                        <div className="admin-users-v2__roles-list">
                          {projectMemberships.map((membership) => (
                            <div className="admin-users-v2__roles-item" key={`${user.id}-${membership.project_id}`}>
                              <div className="admin-users-v2__roles-field">
                                <span className="admin-users-v2__muted">Project</span>
                                <Link
                                  className="admin-users-v2__project-link"
                                  to={`/admin/projects/${membership.project_id}`}
                                >
                                  {membership.project_name}
                                </Link>
                              </div>
                              <div className="admin-users-v2__roles-field admin-users-v2__roles-field--role">
                                <span className="admin-users-v2__muted">Role</span>
                                <span className="status-pill">{membership.role.toUpperCase()}</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="admin-users-v2__muted mb-0">No project roles assigned.</p>
                      )}
                  </div>
                </article>
              );
            })}

            {displayUsers.length === 0 ? (
              <div className="admin-users-v2__empty">
                <i className="bi bi-people" aria-hidden="true" />
                <strong>No users found</strong>
                <span>Try adjusting search or filters.</span>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {confirmDialog ? (
        <Modal
          title={confirmDialog.title}
          message={confirmDialog.message}
          onClose={() => setConfirmDialog(null)}
          onConfirm={() => {
            void confirmDialog.onConfirm();
          }}
          confirmLabel={confirmDialog.confirmLabel}
          cancelLabel="Cancel"
          tone="danger"
        />
      ) : null}

    </section>
  );
};
