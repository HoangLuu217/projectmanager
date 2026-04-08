import { NavLink } from 'react-router-dom';
import { ADMIN_NAV_ITEMS } from './adminNav';

type AdminSidebarProps = {
  isOpen: boolean;
  onToggle: () => void;
  onAfterNavigate: () => void;
};

export const AdminSidebar = ({ isOpen, onToggle, onAfterNavigate }: AdminSidebarProps) => {
  return (
    <aside className={`admin-shell__sidebar${isOpen ? ' is-open' : ''}`} aria-label="Admin sidebar">
      <div className="admin-shell__sidebar-head">
        <div className="admin-shell__brand">
          <span className="admin-shell__badge">Admin</span>
          <h2 className="admin-shell__brand-title">Project Hub</h2>
        </div>

        <button
          type="button"
          className="admin-shell__menu-toggle"
          onClick={onToggle}
          aria-label={isOpen ? 'Collapse admin sidebar' : 'Expand admin sidebar'}
          aria-expanded={isOpen}
        >
          <i
            className={`bi ${isOpen ? 'bi-layout-text-sidebar' : 'bi-layout-text-sidebar-reverse'}`}
            aria-hidden="true"
          />
        </button>
      </div>

      <nav className="admin-shell__nav" aria-label="Admin navigation">
        {ADMIN_NAV_ITEMS.map((item) => (
          <NavLink
            key={item.label}
            to={item.to}
            end={item.to === '/admin'}
            className={({ isActive }) => `admin-shell__link${isActive ? ' active' : ''}`}
            onClick={onAfterNavigate}
          >
            <i className={`bi ${item.icon}`} aria-hidden="true" />
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>
    </aside>
  );
};
