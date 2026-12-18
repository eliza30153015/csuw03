import { createHash, timingSafeEqual } from 'node:crypto';
import { ensureSchema, getSql } from '../_lib/db.js';
import {
  hashPassword,
  setSessionCookie,
  signSessionToken,
  type AuthUser,
} from '../_lib/auth.js';
import { readJsonBody, sendJson, type ApiRequest, type ApiResponse } from '../_lib/http.js';

interface RecoverBody {
  action?: 'verify' | 'reset';
  recoveryKey?: string;
  userId?: string;
  name?: string;
  newEmail?: string;
  newPassword?: string;
}

function isValidRecoveryKey(input: string): boolean {
  const configured = process.env.ADMIN_RECOVERY_KEY;
  if (!configured || !input) return false;
  const a = createHash('sha256').update(input).digest();
  const b = createHash('sha256').update(configured).digest();
  return timingSafeEqual(a, b);
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: '不支援的請求方法。' });
  }

  try {
    if (!process.env.ADMIN_RECOVERY_KEY) {
      return sendJson(res, 503, {
        error: '伺服器尚未設定 ADMIN_RECOVERY_KEY 環境變數，請先於 Vercel 後台設定。',
      });
    }

    const body = await readJsonBody<RecoverBody>(req);
    const recoveryKey = typeof body.recoveryKey === 'string' ? body.recoveryKey.trim() : '';

    if (!isValidRecoveryKey(recoveryKey)) {
      return sendJson(res, 401, { error: '管理員救援密碼不正確。' });
    }

    await ensureSchema();
    const sql = getSql();

    const admins = (await sql`
      SELECT id, email, name, role, status, created_at
      FROM users
      WHERE role = 'admin'
      ORDER BY created_at ASC
    `) as AuthUser[];

    if (body.action === 'verify') {
      return sendJson(res, 200, { admins });
    }

    if (body.action === 'reset') {
      const targetId = typeof body.userId === 'string' ? body.userId.trim() : '';
      const newEmail = typeof body.newEmail === 'string' ? body.newEmail.trim().toLowerCase() : '';
      const newName = typeof body.name === 'string' ? body.name.trim() : '';
      const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';

      if (newEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail)) {
        return sendJson(res, 400, { error: '請輸入有效的電子郵件（Email）。' });
      }
      if (newPassword && newPassword.length < 6) {
        return sendJson(res, 400, { error: '新密碼長度至少需要 6 個字元。' });
      }

      // 情境 A：資料庫尚無任何管理員，直接建立第一位管理員
      if (!targetId) {
        if (admins.length > 0) {
          return sendJson(res, 400, { error: '請選擇要重設的管理員帳號。' });
        }
        if (!newName || !newEmail || !newPassword) {
          return sendJson(res, 400, { error: '建立管理員需填寫姓名、Email 與密碼。' });
        }

        const dup = await sql`SELECT id FROM users WHERE email = ${newEmail} LIMIT 1`;
        if (dup.length > 0) {
          return sendJson(res, 409, { error: '此電子郵件已被其他帳號使用。' });
        }

        const passwordHash = hashPassword(newPassword);
        const created = await sql`
          INSERT INTO users (email, name, password_hash, role, status)
          VALUES (${newEmail}, ${newName}, ${passwordHash}, 'admin', 'active')
          RETURNING id, email, name, role, status, created_at
        `;
        const user = created[0] as AuthUser;
        setSessionCookie(req, res, signSessionToken(user.id));
        return sendJson(res, 200, { user, message: '已成功建立管理員帳號並自動登入。' });
      }

      // 情境 B：更新既有管理員的 Email / 姓名 / 密碼並恢復啟用
      const existingRows = await sql`
        SELECT id, email, name, password_hash, role, status, created_at
        FROM users
        WHERE id = ${targetId} AND role = 'admin'
        LIMIT 1
      `;
      if (existingRows.length === 0) {
        return sendJson(res, 404, { error: '找不到指定的管理員帳號。' });
      }

      const existing = existingRows[0] as AuthUser & { password_hash: string };

      if (newEmail && newEmail !== existing.email) {
        const dup = await sql`
          SELECT id FROM users WHERE email = ${newEmail} AND id <> ${targetId} LIMIT 1
        `;
        if (dup.length > 0) {
          return sendJson(res, 409, { error: '此電子郵件已被其他帳號使用。' });
        }
      }

      const finalEmail = newEmail || existing.email;
      const finalName = newName || existing.name;
      const finalPasswordHash = newPassword ? hashPassword(newPassword) : existing.password_hash;

      const updated = await sql`
        UPDATE users
        SET email = ${finalEmail},
            name = ${finalName},
            password_hash = ${finalPasswordHash},
            status = 'active',
            role = 'admin'
        WHERE id = ${targetId}
        RETURNING id, email, name, role, status, created_at
      `;

      const user = updated[0] as AuthUser;
      setSessionCookie(req, res, signSessionToken(user.id));
      return sendJson(res, 200, {
        user,
        message: '管理員帳號已重設並自動登入。',
      });
    }

    return sendJson(res, 400, { error: '無效的操作類型。' });
  } catch (err) {
    const message = err instanceof Error ? err.message : '管理員救援失敗，請稍後再試。';
    return sendJson(res, 500, { error: message });
  }
}
