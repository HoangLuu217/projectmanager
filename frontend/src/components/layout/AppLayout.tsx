import type { ReactNode } from 'react';
import type { UserInfo } from '../../services/user.service';
import { Sidebar } from './Sidebar';
import { TopBar } from './TopBar';

type AppLayoutProps = {
  children: ReactNode;
  user?: UserInfo | null;
  notifications?: number;
};

export const AppLayout = ({ children, user, notifications = 0 }: AppLayoutProps) => {
  return (
    <div className="app-layout">
      <Sidebar />
      <div className="app-main">
        <TopBar user={user} notifications={notifications} />
        <main className="content-area">{children}</main>
      </div>
    </div>
  );
};
