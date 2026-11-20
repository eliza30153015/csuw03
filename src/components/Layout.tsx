import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

interface LayoutProps {
  title?: string;
  showBack?: boolean;
  children: ReactNode;
}

export function Layout({ title, showBack = false, children }: LayoutProps) {
  const { user, signOut } = useAuth();

  return (
    <div className="app-shell">
      <header className="top-bar">
        <div className="top-bar-left">
          {showBack ? (
            <Link to="/" className="back-link">
              ← 返回工具列表
            </Link>
          ) : (
            <span className="brand">我的實驗室工具箱</span>
          )}
        </div>
        <div className="top-bar-right">
          {user?.email && <span className="user-email mono">{user.email}</span>}
          <button type="button" className="btn-secondary" onClick={() => void signOut()}>
            登出
          </button>
        </div>
      </header>

      <main className="main-content">
        {title && <h1 className="page-title">{title}</h1>}
        {children}
      </main>
    </div>
  );
}
