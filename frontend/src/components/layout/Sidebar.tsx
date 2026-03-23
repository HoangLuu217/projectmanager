import { NavLink } from 'react-router-dom';

export const Sidebar = () => {
  return (
    <aside className="sidebar">
      <div className="sidebar-brand">
        <span className="brand-dot" />
        <div>
          <p className="brand-title">Project Hub</p>
          <p className="brand-subtitle">Workspace</p>
        </div>
      </div>

      <nav className="sidebar-nav">
        <NavLink to="/home" className={({ isActive }) => `sidebar-link${isActive ? ' active' : ''}`}>
          Dashboard
        </NavLink>
        <NavLink to="/my-projects" className={({ isActive }) => `sidebar-link${isActive ? ' active' : ''}`}>
          My Projects
        </NavLink>

        <NavLink
          to="/projects/1/sprints"
          className={({ isActive }) => `sidebar-link${isActive ? ' active' : ''}`}>
          Sprints
        </NavLink>

        <NavLink
          to="/projects/14/gitlab"
          className={({ isActive }) => `sidebar-link${isActive ? ' active' : ''}`}>
          DevOps & Security
        </NavLink>

        <NavLink to="/profile" className={({ isActive }) => `sidebar-link${isActive ? ' active' : ''}`}>
          Profile
        </NavLink>
      </nav>
    </aside>
  );
};