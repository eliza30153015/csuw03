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
            <span className="brand-wrap">
              <span className="brand-icon" aria-hidden="true">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M9 3h6" />
                  <path d="M10 3v6l-5 9a2 2 0 0 0 1.7 3h10.6a2 2 0 0 0 1.7-3l-5-9V3" />
                </svg>
              </span>
              <span className="brand">我的實驗室工具箱</span>
            </span>
          )}
        </div>
        <div className="top-bar-right">
          {user?.email ? (
            <>
              <span className="user-badge mono">{user.email}</span>
              <button type="button" className="btn-secondary" onClick={() => void signOut()}>
                登出
              </button>
            </>
          ) : (
            <span className="user-badge">本機使用中</span>
          )}
        </div>
      </header>

      <main className="main-content">
        {title && <h1 className="page-title">{title}</h1>}
        {children}
      </main>
    </div>
  );
}
