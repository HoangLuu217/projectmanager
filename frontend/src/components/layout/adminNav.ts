export type AdminNavItem = {
  to: string;
  label: string;
  icon: string;
  description: string;
};

export const ADMIN_NAV_ITEMS: readonly AdminNavItem[] = [
  { to: '/admin/users', label: 'User Access', icon: 'bi-people', description: 'Tai khoan, vai tro va luong phe duyet.' },
  { to: '/admin/projects', label: 'Projects', icon: 'bi-kanban', description: 'Quan tri du an va quy tac so huu.' },
] as const;
