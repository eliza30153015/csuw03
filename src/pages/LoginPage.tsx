import { useState, type FormEvent } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

export function LoginPage() {
  const { user, loading, isConfigured, signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!loading && user) {
    return <Navigate to="/" replace />;
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      await signIn(email.trim(), password);
    } catch (err) {
      setError(err instanceof Error ? err.message : '登入失敗');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="login-page">
      <div className="login-box">
        <h1>我的實驗室工具箱</h1>
        <p className="muted">僅限經授權的實驗室同事登入使用。</p>

        {!isConfigured && (
          <div className="message-error">
            尚未設定 Supabase 連線資訊（<code>.env</code>）。請先複製 <code>.env.example</code> 為{' '}
            <code>.env</code> 並填入專案金鑰後重新啟動。
          </div>
        )}

        <form onSubmit={handleSubmit} className="login-form">
          <label className="field">
            <span>電子郵件（Email）</span>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="colleague@lab.org"
              disabled={!isConfigured || submitting}
            />
          </label>

          <label className="field">
            <span>密碼</span>
            <input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="請輸入密碼"
              disabled={!isConfigured || submitting}
            />
          </label>

          {error && <p className="message-error">{error}</p>}

          <button type="submit" className="btn-primary" disabled={!isConfigured || submitting}>
            {submitting ? '登入中...' : '登入'}
          </button>
        </form>
      </div>
    </div>
  );
}
