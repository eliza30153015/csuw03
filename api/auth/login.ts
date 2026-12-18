import { ensureSchema, getSql } from '../_lib/db.js';
import {
  setSessionCookie,
  signSessionToken,
  verifyPassword,
  type AuthUser,
} from '../_lib/auth.js';
import { readJsonBody, sendJson, type ApiRequest, type ApiResponse } from '../_lib/http.js';

interface LoginBody {
  email?: string;
  password?: string;
}

interface UserRow extends AuthUser {
  password_hash: string;
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: '不支援的請求方法。' });
  }

  try {
    const body = await readJsonBody<LoginBody>(req);
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (!email || !password) {
      return sendJson(res, 400, { error: '請輸入電子郵件與密碼。' });
    }

    await ensureSchema();
    const sql = getSql();

    const rows = await sql`
      SELECT id, email, name, password_hash, role, status, created_at
      FROM users
      WHERE email = ${email}
      LIMIT 1
    `;

    if (rows.length === 0) {
      return sendJson(res, 401, { error: '電子郵件或密碼不正確。' });
    }

    const row = rows[0] as UserRow;
    if (!verifyPassword(password, row.password_hash)) {
      return sendJson(res, 401, { error: '電子郵件或密碼不正確。' });
    }

    if (row.status === 'pending') {
      return sendJson(res, 403, {
        error: '您的帳號尚在「待審核」中，請等待管理員核准後再登入。',
      });
    }

    if (row.status === 'disabled') {
      return sendJson(res, 403, {
        error: '此帳號已被管理員停用，若有疑問請聯繫管理員。',
      });
    }

    const token = signSessionToken(row.id);
    setSessionCookie(req, res, token);

    const user: AuthUser = {
      id: row.id,
      email: row.email,
      name: row.name,
      role: row.role,
      status: row.status,
      created_at: row.created_at,
    };

    return sendJson(res, 200, { user });
  } catch (err) {
    const message = err instanceof Error ? err.message : '登入失敗，請稍後再試。';
    return sendJson(res, 500, { error: message });
  }
}
