import { useEffect, useState, type ReactNode } from 'react';
import { Outlet } from 'react-router-dom';
import { userService, type UserInfo } from '../../services/user.service';
import { Sidebar } from './Sidebar';
import { TopBar } from './TopBar';

type AppLayoutProps = {
  children?: ReactNode;
  notificationsCount?: number;
};

export const AppLayout = ({ children, notificationsCount }: AppLayoutProps) => {
  const [user, setUser] = useState<UserInfo | null>(null);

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
    void loadCurrentUser();
    return () => {
      isMounted = false;
    };
  }, []);

  return (
    <div className="app-layout">
      <Sidebar />
      <div className="app-main">
        <TopBar user={user} notificationsCount={notificationsCount} />
        <main className="content-area">{children ?? <Outlet />}</main>
      </div>
    </div>
  );
};
