export type AdminNavItem = {
  to: string;
  label: string;
  icon: string;
  description: string;
};

export const ADMIN_NAV_ITEMS: readonly AdminNavItem[] = [
  { to: '/admin', label: 'Dashboard', icon: 'bi-speedometer2', description: 'Tong quan trang thai va tac vu nhanh.' },
  { to: '/admin/users', label: 'User Access', icon: 'bi-people', description: 'Tai khoan, vai tro va luong phe duyet.' },
  { to: '/admin/projects', label: 'Projects', icon: 'bi-kanban', description: 'Quan tri du an va quy tac so huu.' },
  { to: '/admin/sprints', label: 'Sprints', icon: 'bi-calendar-check', description: 'Manage all sprints across projects.' },
  { to: '/admin/tasks', label: 'Tasks', icon: 'bi-check2-square', description: 'Manage and monitor all tasks.' },
  { to: '/admin/comments', label: 'Comments', icon: 'bi-chat-dots', description: 'Review discussions and comments.' },
  { to: '/admin/gitlab-issues', label: 'GitLab Issues', icon: 'bi-git', description: 'Manage GitLab issues and merge requests.' },
  { to: '/admin/meetings', label: 'Meetings', icon: 'bi-camera-video', description: 'Control video meetings and sessions.' },
  { to: '/admin/analytics', label: 'Sprint Analytics', icon: 'bi-graph-up', description: 'Analytics, burndown, timeline, and workload.' },
  { to: '/admin/security', label: 'Security', icon: 'bi-shield-check', description: 'Canh bao, token va chinh sach bao mat.' },
  { to: '/admin/audit', label: 'Audit Logs', icon: 'bi-activity', description: 'Lich su hanh dong va su kien he thong.' },
  { to: '/admin/settings', label: 'Settings', icon: 'bi-gear', description: 'Cau hinh chung cho khu vuc admin.' },
] as const;
