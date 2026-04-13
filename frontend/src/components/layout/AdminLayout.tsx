import { useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { AdminHeader } from './AdminHeader';
import { AdminSidebar } from './AdminSidebar';

const DESKTOP_QUERY = '(min-width: 992px)';

const isDesktopViewport = () =>
  typeof window !== 'undefined' && window.matchMedia(DESKTOP_QUERY).matches;

export const AdminLayout = () => {
  const [isDesktop, setIsDesktop] = useState(isDesktopViewport);
  const [isSidebarOpen, setIsSidebarOpen] = useState(isDesktopViewport);
  const { pathname } = useLocation();

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    const mediaQuery = window.matchMedia(DESKTOP_QUERY);
    const handleViewportChange = (event: MediaQueryListEvent) => {
      setIsDesktop(event.matches);
      if (!event.matches) {
        setIsSidebarOpen(false);
      }
    };

    setIsDesktop(mediaQuery.matches);
    if (!mediaQuery.matches) {
      setIsSidebarOpen(false);
    }

    mediaQuery.addEventListener('change', handleViewportChange);
    return () => mediaQuery.removeEventListener('change', handleViewportChange);
  }, []);

  useEffect(() => {
    if (!isDesktop) {
      setIsSidebarOpen(false);
    }
  }, [pathname, isDesktop]);

  return (
    <div
      className={`admin-shell${isSidebarOpen ? ' admin-shell--sidebar-open' : ' admin-shell--sidebar-collapsed'}`}
    >
      <div className="admin-shell__body">
        <AdminSidebar
          isOpen={isSidebarOpen}
          onToggle={() => setIsSidebarOpen((prev) => !prev)}
          onAfterNavigate={() => {
            if (!isDesktopViewport()) {
              setIsSidebarOpen(false);
            }
          }}
        />

        <div className="admin-shell__main">
          <AdminHeader
            sidebarExpanded={isSidebarOpen}
            isMobile={!isDesktop}
            onToggleSidebar={() => setIsSidebarOpen((prev) => !prev)}
          />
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
