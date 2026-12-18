import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Layout } from '../components/Layout';
import { useAuth, type AuthUser, type UserRole, type UserStatus } from '../contexts/AuthContext';

type StatusFilter = 'all' | UserStatus;

function statusText(status: UserStatus): string {
  if (status === 'pending') return '待審核';
  if (status === 'active') return '已啟用';
  return '已停用';
}

export function AdminUsersPage() {
  const { user: currentUser, refreshUser } = useAuth();
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  // 編輯帳號（改姓名、Email、重設密碼、角色）
  const [editingUser, setEditingUser] = useState<AuthUser | null>(null);
  const [editName, setEditName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editRole, setEditRole] = useState<UserRole>('member');
  const [editPassword, setEditPassword] = useState('');

  async function loadUsers() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/users', {
        method: 'GET',
        credentials: 'include',
      });
      const data = (await res.json().catch(() => ({}))) as {
        users?: AuthUser[];
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || '讀取會員名單失敗');
      }
      setUsers(data.users ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : '讀取會員名單失敗');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadUsers();
  }, []);

  function openEdit(target: AuthUser) {
    setEditingUser(target);
    setEditName(target.name);
    setEditEmail(target.email);
    setEditRole(target.role);
    setEditPassword('');
    setError(null);
    setMessage(null);
  }

  async function handleUpdateStatus(target: AuthUser, nextStatus: UserStatus) {
    setUpdatingId(target.id);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch('/api/admin/users', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ userId: target.id, status: nextStatus }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        user?: AuthUser;
        error?: string;
      };
      if (!res.ok || !data.user) {
        throw new Error(data.error || '更新會員狀態失敗');
      }
      setUsers((prev) => prev.map((u) => (u.id === data.user!.id ? data.user! : u)));
      setMessage(`已將 ${target.name}（${target.email}）設為「${statusText(nextStatus)}」。`);
    } catch (err) {
      setError(err instanceof Error ? err.message : '更新會員狀態失敗');
    } finally {
      setUpdatingId(null);
    }
  }

  async function handleSaveEdit(event: FormEvent) {
    event.preventDefault();
    if (!editingUser) return;

    setUpdatingId(editingUser.id);
    setError(null);
    setMessage(null);

    try {
      const res = await fetch('/api/admin/users', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          userId: editingUser.id,
          name: editName.trim(),
          email: editEmail.trim(),
          role: editRole,
          password: editPassword || undefined,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        user?: AuthUser;
        error?: string;
      };
      if (!res.ok || !data.user) {
        throw new Error(data.error || '儲存會員資料失敗');
      }

      setUsers((prev) => prev.map((u) => (u.id === data.user!.id ? data.user! : u)));
      if (currentUser?.id === data.user.id) {
        await refreshUser();
      }
      setMessage(
        `已更新 ${data.user.name}（${data.user.email}）的資料${editPassword ? '與新密碼' : ''}。`
      );
      setEditingUser(null);
      setEditPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : '儲存會員資料失敗');
    } finally {
      setUpdatingId(null);
    }
  }

  const counts = useMemo(() => {
    return {
      all: users.length,
      pending: users.filter((u) => u.status === 'pending').length,
      active: users.filter((u) => u.status === 'active').length,
      disabled: users.filter((u) => u.status === 'disabled').length,
    };
  }, [users]);

  const visibleUsers = useMemo(() => {
    if (filter === 'all') return users;
    return users.filter((u) => u.status === filter);
  }, [users, filter]);

  return (
    <Layout title="會員管理" showBack>
      <div className="tool-container">
        <section className="panel">
          <div className="panel-header">
            <div>
              <h2>會員名單與帳號審核</h2>
              <div className="summary-pills">
                <span className="stat-pill">總人數：{counts.all}</span>
                <span className={`stat-pill ${counts.pending > 0 ? 'stat-pill-error' : ''}`}>
                  待審核：{counts.pending}
                </span>
                <span className="stat-pill stat-pill-ok">已啟用：{counts.active}</span>
                <span className="stat-pill">已停用：{counts.disabled}</span>
              </div>
            </div>

            <div className="actions">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => void loadUsers()}
                disabled={loading}
              >
                {loading ? '載入中...' : '重新整理'}
              </button>
            </div>
          </div>

          <div className="actions" style={{ marginBottom: '14px' }}>
            {(
              [
                { key: 'all', label: `全部 (${counts.all})` },
                { key: 'pending', label: `待審核 (${counts.pending})` },
                { key: 'active', label: `已啟用 (${counts.active})` },
                { key: 'disabled', label: `已停用 (${counts.disabled})` },
              ] as const
            ).map((item) => (
              <button
                key={item.key}
                type="button"
                className={filter === item.key ? 'btn-primary btn-secondary' : 'btn-secondary'}
                onClick={() => setFilter(item.key)}
              >
                {item.label}
              </button>
            ))}
          </div>

          {error && <p className="message-error" style={{ marginBottom: '12px' }}>{error}</p>}
          {message && <p className="message-info" style={{ marginBottom: '12px' }}>{message}</p>}

          {editingUser && (
            <form
              onSubmit={handleSaveEdit}
              style={{
                marginBottom: '16px',
                padding: '16px',
                borderRadius: '10px',
                border: '1px solid var(--border)',
                background: 'var(--bg-page)',
              }}
            >
              <div className="panel-header" style={{ marginBottom: '10px' }}>
                <strong style={{ fontSize: '14.5px' }}>
                  編輯帳號 / 重設密碼：{editingUser.name}（{editingUser.email}）
                </strong>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setEditingUser(null)}
                >
                  取消
                </button>
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                  gap: '12px',
                }}
              >
                <label className="field">
                  <span>姓名 / 暱稱</span>
                  <input
                    type="text"
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                  />
                </label>

                <label className="field">
                  <span>登入 Email</span>
                  <input
                    type="email"
                    required
                    value={editEmail}
                    onChange={(e) => setEditEmail(e.target.value)}
                  />
                </label>

                <label className="field">
                  <span>權限角色</span>
                  <select
                    value={editRole}
                    disabled={currentUser?.id === editingUser.id}
                    onChange={(e) => setEditRole(e.target.value as UserRole)}
                    style={{
                      padding: '9px 10px',
                      border: '1px solid var(--border)',
                      borderRadius: '6px',
                      fontSize: '14px',
                      background: 'var(--bg)',
                    }}
                  >
                    <option value="member">一般會員</option>
                    <option value="admin">管理員</option>
                  </select>
                </label>

                <label className="field">
                  <span>重設新密碼（不改請留空）</span>
                  <input
                    type="password"
                    minLength={6}
                    value={editPassword}
                    onChange={(e) => setEditPassword(e.target.value)}
                    placeholder="至少 6 字元，留空則不變更"
                  />
                </label>
              </div>

              <div className="actions" style={{ marginTop: '12px', justifyContent: 'flex-end' }}>
                <button
                  type="submit"
                  className="btn-primary"
                  disabled={updatingId === editingUser.id}
                >
                  {updatingId === editingUser.id ? '儲存中...' : '儲存變更'}
                </button>
              </div>
            </form>
          )}

          {loading ? (
            <p className="muted">正在讀取會員名單...</p>
          ) : visibleUsers.length === 0 ? (
            <p className="muted" style={{ margin: 0 }}>
              目前此分類沒有會員資料。
            </p>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>姓名 / 暱稱</th>
                    <th>Email</th>
                    <th>角色</th>
                    <th>狀態</th>
                    <th>註冊時間</th>
                    <th>操作</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleUsers.map((u) => {
                    const isSelf = currentUser?.id === u.id;
                    const isBusy = updatingId === u.id;

                    return (
                      <tr
                        key={u.id}
                        className={
                          u.status === 'pending'
                            ? 'row-warning'
                            : u.status === 'disabled'
                              ? 'row-muted'
                              : undefined
                        }
                      >
                        <td style={{ fontWeight: 600 }}>
                          {u.name}
                          {isSelf && (
                            <span className="muted" style={{ fontWeight: 400, marginLeft: '6px' }}>
                              （我自己）
                            </span>
                          )}
                        </td>
                        <td className="mono">{u.email}</td>
                        <td>{u.role === 'admin' ? '管理員' : '一般會員'}</td>
                        <td>
                          <span
                            className={
                              u.status === 'active'
                                ? 'status-ok'
                                : u.status === 'pending'
                                  ? 'status-warning'
                                  : 'status-error'
                            }
                          >
                            {statusText(u.status)}
                          </span>
                        </td>
                        <td className="mono">
                          {new Date(u.created_at).toLocaleString('zh-TW')}
                        </td>
                        <td>
                          <div className="actions" style={{ gap: '6px' }}>
                            <button
                              type="button"
                              className="btn-secondary"
                              disabled={isBusy}
                              onClick={() => openEdit(u)}
                            >
                              編輯 / 改密碼
                            </button>
                            {u.status === 'pending' && (
                              <>
                                <button
                                  type="button"
                                  className="btn-primary btn-secondary"
                                  disabled={isBusy}
                                  onClick={() => void handleUpdateStatus(u, 'active')}
                                >
                                  核准啟用
                                </button>
                                <button
                                  type="button"
                                  className="btn-secondary"
                                  disabled={isBusy}
                                  onClick={() => void handleUpdateStatus(u, 'disabled')}
                                >
                                  停用
                                </button>
                              </>
                            )}
                            {u.status === 'active' && !isSelf && (
                              <button
                                type="button"
                                className="btn-secondary"
                                disabled={isBusy}
                                onClick={() => void handleUpdateStatus(u, 'disabled')}
                              >
                                停用帳號
                              </button>
                            )}
                            {u.status === 'disabled' && (
                              <button
                                type="button"
                                className="btn-primary btn-secondary"
                                disabled={isBusy}
                                onClick={() => void handleUpdateStatus(u, 'active')}
                              >
                                重新啟用
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </Layout>
  );
}
