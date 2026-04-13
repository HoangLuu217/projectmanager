import { useEffect, useState, type ReactNode } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { userService, type UserInfo } from '../../services/user.service';
import { Sidebar } from './Sidebar';
import { TopBar } from './TopBar';

type AppLayoutProps = {
  children?: ReactNode;
  notificationsCount?: number;
};

export const AppLayout = ({ children, notificationsCount }: AppLayoutProps) => {
  const location = useLocation();
  const [user, setUser] = useState<UserInfo | null>(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const isGitlabRoute = /^\/projects\/[^/]+\/gitlab(?:\/overview|\/commits|\/merge-requests|\/pipelines|\/security|\/members)(\/.*)?$/.test(location.pathname);
  const isTeamsRoute = /^\/projects\/[^/]+\/teams(?:\/.*)?$/.test(location.pathname);
  const isRouteWithCompactTopbar = isGitlabRoute || isTeamsRoute;
  const isMobileSidebarRoute = isGitlabRoute || isTeamsRoute;

  useEffect(() => {
    let isMounted = true;
    const loadCurrentUser = async () => {
      try {
        const currentUser = await userService.getCurrentUser();
        if (isMounted) {
          setUser(currentUser);
        }
      } catch (error) {
        console.error('Failed to load current user for layout:', error);
      }
    };

    const handleProfileUpdated = (event: Event) => {
      const customEvent = event as CustomEvent<{ full_name?: string; avatar_url?: string | null }>;
      const nextName = customEvent.detail?.full_name;
      const nextAvatarUrl = customEvent.detail?.avatar_url;

      setUser((prev) => {
        if (!prev) {
          return prev;
        }

        return {
          ...prev,
          full_name: nextName || prev.full_name,
          avatar_url: typeof nextAvatarUrl === 'string' ? nextAvatarUrl : prev.avatar_url,
        };
      });

      void loadCurrentUser();
    };

    void loadCurrentUser();
    window.addEventListener('user:profile-updated', handleProfileUpdated);

    return () => {
      isMounted = false;
      window.removeEventListener('user:profile-updated', handleProfileUpdated);
    };
  }, []);

  useEffect(() => {
    setIsSidebarOpen(false);
  }, [location.pathname]);
  return (
    <div className={`app-layout${isSidebarOpen ? ' sidebar-open' : ''}${isGitlabRoute ? ' gitlab-mobile-sidebar' : ''}${isMobileSidebarRoute ? ' mobile-sidebar-route' : ''}${isRouteWithCompactTopbar ? ' mobile-topbar-actions' : ''}`}>
      <Sidebar isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />
      <div className={`sidebar-backdrop${isSidebarOpen ? ' is-open' : ''}`} onClick={() => setIsSidebarOpen(false)} />
      <div className="app-main">
        <TopBar
          user={user}
          notificationsCount={notificationsCount}
          onToggleSidebar={() => setIsSidebarOpen((prev) => !prev)}
        />
        <main className="content-area">{children ?? <Outlet />}</main>
      </div>
    </div>
  );
};
