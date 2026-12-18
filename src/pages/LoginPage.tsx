import { useState, type FormEvent } from 'react';
import { Navigate } from 'react-router-dom';
import { LabMascot3D } from '../components/LabMascot3D';
import { useAuth, type AuthUser } from '../contexts/AuthContext';

type AuthTab = 'login' | 'register' | 'recover';

export function LoginPage() {
  const { user, loading, signIn, register, refreshUser } = useAuth();
  const [tab, setTab] = useState<AuthTab>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  // 管理員救援狀態
  const [recoveryKey, setRecoveryKey] = useState('');
  const [recoveryVerified, setRecoveryVerified] = useState(false);
  const [adminList, setAdminList] = useState<AuthUser[]>([]);
  const [selectedAdminId, setSelectedAdminId] = useState('');
  const [recoverName, setRecoverName] = useState('');
  const [recoverEmail, setRecoverEmail] = useState('');
  const [recoverPassword, setRecoverPassword] = useState('');

  if (!loading && user) {
    return <Navigate to="/" replace />;
  }

  function switchTab(nextTab: AuthTab) {
    setTab(nextTab);
    setError(null);
    setInfoMessage(null);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setInfoMessage(null);
    setSubmitting(true);

    try {
      if (tab === 'login') {
        await signIn(email.trim(), password);
      } else if (tab === 'register') {
        const result = await register(name.trim(), email.trim(), password);
        if (!result.autoLogin) {
          setInfoMessage(result.message);
          setPassword('');
          setTab('login');
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : tab === 'login' ? '登入失敗' : '註冊失敗');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleVerifyRecoveryKey(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setInfoMessage(null);
    setSubmitting(true);

    try {
      const res = await fetch('/api/auth/recover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          action: 'verify',
          recoveryKey: recoveryKey.trim(),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        admins?: AuthUser[];
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || '驗證救援密碼失敗');
      }

      const admins = data.admins ?? [];
      setAdminList(admins);
      setRecoveryVerified(true);

      if (admins.length > 0) {
        setSelectedAdminId(admins[0].id);
        setRecoverName(admins[0].name);
        setRecoverEmail(admins[0].email);
        setRecoverPassword('');
        setInfoMessage('驗證成功！以下為目前的管理員帳號，可直接修改帳號或重設密碼。');
      } else {
        setSelectedAdminId('');
        setRecoverName('');
        setRecoverEmail('');
        setRecoverPassword('');
        setInfoMessage('驗證成功！目前系統尚無管理員，請填寫下方資料建立第一位管理員。');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '驗證救援密碼失敗');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResetAdmin(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setInfoMessage(null);
    setSubmitting(true);

    try {
      const res = await fetch('/api/auth/recover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          action: 'reset',
          recoveryKey: recoveryKey.trim(),
          userId: selectedAdminId || undefined,
          name: recoverName.trim() || undefined,
          newEmail: recoverEmail.trim() || undefined,
          newPassword: recoverPassword || undefined,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        user?: AuthUser;
        message?: string;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || '重設管理員帳號失敗');
      }

      await refreshUser();
    } catch (err) {
      setError(err instanceof Error ? err.message : '重設管理員帳號失敗');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="login-page">
      <div className="login-split-shell">
        {/* 左側：莫蘭迪 3D 互動展示台 */}
        <div className="login-stage">
          <div className="login-stage-badge">MY LAB TOOLBOX</div>
          <h2 className="login-stage-title">歡迎來到實驗室工具箱</h2>
          <p className="login-stage-desc">
            整合日常數據換算、ICP-MS 檢量線、TEQ 計算與 QC 品管管制圖，安全保存每一次分析紀錄。
          </p>
          <div className="login-stage-3d">
            <LabMascot3D
              src="./models/login-lab-3d.glb"
              alt="Q 版莫蘭迪小顯微鏡與實驗室 3D 互動場景"
              variant="login"
            />
          </div>
        </div>

        {/* 右側：登入 / 註冊 / 管理員救援表單 */}
        <div className="login-box">
          <div className="login-brand-header">
          <span className="login-brand-icon" aria-hidden="true">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 3h6" />
              <path d="M10 3v6l-5 9a2 2 0 0 0 1.7 3h10.6a2 2 0 0 0 1.7-3l-5-9V3" />
              <path d="M8.5 14h7" />
            </svg>
          </span>
          <div>
            <h1 style={{ margin: 0 }}>我的實驗室工具箱</h1>
            <p className="muted" style={{ margin: '2px 0 0', fontSize: '13.5px' }}>
              僅限經授權的實驗室同事登入使用
            </p>
          </div>
        </div>

        <div className="actions" style={{ marginTop: '14px', gap: '6px' }}>
          <button
            type="button"
            className={tab === 'login' ? 'btn-primary' : ''}
            style={{ flex: 1 }}
            onClick={() => switchTab('login')}
            disabled={submitting}
          >
            帳號登入
          </button>
          <button
            type="button"
            className={tab === 'register' ? 'btn-primary' : ''}
            style={{ flex: 1 }}
            onClick={() => switchTab('register')}
            disabled={submitting}
          >
            註冊帳號
          </button>
          <button
            type="button"
            className={tab === 'recover' ? 'btn-primary' : ''}
            style={{ flex: 1 }}
            onClick={() => switchTab('recover')}
            disabled={submitting}
          >
            管理員救援
          </button>
        </div>

        {tab !== 'recover' ? (
          <form onSubmit={handleSubmit} className="login-form">
            {tab === 'register' && (
              <label className="field">
                <span>姓名或暱稱</span>
                <input
                  type="text"
                  required
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="例如：王小明"
                  disabled={submitting}
                />
              </label>
            )}

            <label className="field">
              <span>電子郵件（Email）</span>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="colleague@lab.org"
                disabled={submitting}
              />
            </label>

            <label className="field">
              <span>密碼{tab === 'register' ? '（至少 6 個字元）' : ''}</span>
              <input
                type="password"
                required
                minLength={tab === 'register' ? 6 : undefined}
                autoComplete={tab === 'login' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="請輸入密碼"
                disabled={submitting}
              />
            </label>

            {tab === 'register' && (
              <p className="muted" style={{ margin: 0, fontSize: '12.5px' }}>
                第一位註冊者將自動成為管理員；之後註冊的帳號需待管理員核准才能登入。
              </p>
            )}

            {tab === 'login' && (
              <p className="muted" style={{ margin: 0, fontSize: '12.5px' }}>
                一般同事忘記密碼請聯繫管理員重設；管理員忘記帳密請點上方「管理員救援」。
              </p>
            )}

            {infoMessage && <p className="message-info" style={{ margin: 0 }}>{infoMessage}</p>}
            {error && <p className="message-error" style={{ margin: 0 }}>{error}</p>}

            <button type="submit" className="btn-primary" disabled={submitting}>
              {submitting
                ? tab === 'login'
                  ? '登入中...'
                  : '註冊中...'
                : tab === 'login'
                  ? '登入'
                  : '送出註冊'}
            </button>
          </form>
        ) : !recoveryVerified ? (
          <form onSubmit={handleVerifyRecoveryKey} className="login-form">
            <p className="muted" style={{ margin: 0, fontSize: '13px' }}>
              請輸入 Vercel 專案環境變數中設定的 <code>ADMIN_RECOVERY_KEY</code>（管理員救援密碼），驗證後即可查看並修改管理員帳號與密碼。
            </p>
            <label className="field">
              <span>管理員救援密碼</span>
              <input
                type="password"
                required
                value={recoveryKey}
                onChange={(e) => setRecoveryKey(e.target.value)}
                placeholder="請輸入 Vercel 後台的救援密碼"
                disabled={submitting}
              />
            </label>

            {infoMessage && <p className="message-info" style={{ margin: 0 }}>{infoMessage}</p>}
            {error && <p className="message-error" style={{ margin: 0 }}>{error}</p>}

            <button type="submit" className="btn-primary" disabled={submitting}>
              {submitting ? '驗證中...' : '驗證救援密碼'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleResetAdmin} className="login-form">
            {adminList.length > 0 && (
              <label className="field">
                <span>選擇要修改的管理員帳號</span>
                <select
                  value={selectedAdminId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setSelectedAdminId(nextId);
                    const found = adminList.find((a) => a.id === nextId);
                    if (found) {
                      setRecoverName(found.name);
                      setRecoverEmail(found.email);
                    }
                  }}
                  style={{
                    padding: '9px 10px',
                    border: '1px solid var(--border)',
                    borderRadius: '6px',
                    fontSize: '14px',
                    background: 'var(--bg)',
                  }}
                  disabled={submitting}
                >
                  {adminList.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}（{a.email}）
                    </option>
                  ))}
                </select>
              </label>
            )}

            <label className="field">
              <span>管理員姓名 / 暱稱</span>
              <input
                type="text"
                required
                value={recoverName}
                onChange={(e) => setRecoverName(e.target.value)}
                placeholder="例如：管理員"
                disabled={submitting}
              />
            </label>

            <label className="field">
              <span>登入 Email（可修改）</span>
              <input
                type="email"
                required
                value={recoverEmail}
                onChange={(e) => setRecoverEmail(e.target.value)}
                placeholder="admin@lab.org"
                disabled={submitting}
              />
            </label>

            <label className="field">
              <span>
                設定新密碼（至少 6 字元
                {adminList.length > 0 ? '，若不改密碼可留空' : ''}）
              </span>
              <input
                type="password"
                required={adminList.length === 0}
                minLength={6}
                value={recoverPassword}
                onChange={(e) => setRecoverPassword(e.target.value)}
                placeholder={adminList.length > 0 ? '留空則維持原本密碼' : '請設定管理員密碼'}
                disabled={submitting}
              />
            </label>

            {infoMessage && <p className="message-info" style={{ margin: 0 }}>{infoMessage}</p>}
            {error && <p className="message-error" style={{ margin: 0 }}>{error}</p>}

            <div className="actions" style={{ gap: '8px' }}>
              <button
                type="button"
                style={{ flex: 1 }}
                disabled={submitting}
                onClick={() => {
                  setRecoveryVerified(false);
                  setError(null);
                  setInfoMessage(null);
                }}
              >
                返回上一步
              </button>
              <button type="submit" className="btn-primary" style={{ flex: 2 }} disabled={submitting}>
                {submitting ? '儲存並登入中...' : '儲存並立即登入'}
              </button>
            </div>
          </form>
        )}
        </div>
      </div>
    </div>
  );
}
