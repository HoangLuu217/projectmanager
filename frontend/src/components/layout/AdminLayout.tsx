import { useState } from 'react';
import { Outlet } from 'react-router-dom';
import { AdminHeader } from './AdminHeader';
import { AdminSidebar } from './AdminSidebar';

const isWideViewport = () =>
  typeof window !== 'undefined' && window.matchMedia('(min-width: 992px)').matches;

export const AdminLayout = () => {
  const [isSidebarOpen, setIsSidebarOpen] = useState(isWideViewport);

  return (
    <div
      className={`admin-shell${isSidebarOpen ? ' admin-shell--sidebar-open' : ' admin-shell--sidebar-collapsed'}`}
    >
      <div className="admin-shell__body">
        <AdminSidebar
          isOpen={isSidebarOpen}
          onToggle={() => setIsSidebarOpen((prev) => !prev)}
          onAfterNavigate={() => setIsSidebarOpen(false)}
        />

        <div className="admin-shell__main">
          <AdminHeader sidebarExpanded={isSidebarOpen} />
          <main className="admin-shell__content">
            <div className="admin-shell__outlet">
              <Outlet />
            </div>
          </main>
        </div>
      </div>

      {isSidebarOpen ? (
        <button
          type="button"
          className="admin-shell__backdrop"
          aria-label="Close menu"
          onClick={() => setIsSidebarOpen(false)}
        />
      ) : null}
    </div>
  );
};
