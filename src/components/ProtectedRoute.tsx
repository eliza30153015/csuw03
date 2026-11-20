import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { user, loading, isConfigured } = useAuth();

  // 尚未設定 Supabase 連線前，暫時略過登入介面以便本機直接使用
  if (!isConfigured) {
    return <>{children}</>;
  }

  if (loading) {
    return (
      <div className="page-center">
        <p className="muted">驗證登入狀態中...</p>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
}
