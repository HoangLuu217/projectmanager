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
] as const;
