import { ensureSchema, getSql } from '../_lib/db.js';
import { hashPassword, setSessionCookie, signSessionToken, type AuthUser } from '../_lib/auth.js';
import { readJsonBody, sendJson, type ApiRequest, type ApiResponse } from '../_lib/http.js';

interface RegisterBody {
  name?: string;
  email?: string;
  password?: string;
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: '不支援的請求方法。' });
  }

  try {
    const body = await readJsonBody<RegisterBody>(req);
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (!name) {
      return sendJson(res, 400, { error: '請填寫姓名或暱稱。' });
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return sendJson(res, 400, { error: '請輸入有效的電子郵件（Email）。' });
    }
    if (password.length < 6) {
      return sendJson(res, 400, { error: '密碼長度至少需要 6 個字元。' });
    }

    await ensureSchema();
    const sql = getSql();

    const existing = await sql`SELECT id FROM users WHERE email = ${email} LIMIT 1`;
    if (existing.length > 0) {
      return sendJson(res, 409, { error: '此電子郵件已經註冊過了。' });
    }

    const passwordHash = hashPassword(password);

    // 原子化判斷：若資料表還沒有任何帳號，第一位註冊者自動成為管理員並直接啟用
    const inserted = await sql`
      INSERT INTO users (email, name, password_hash, role, status)
      SELECT
        ${email},
        ${name},
        ${passwordHash},
        CASE WHEN NOT EXISTS (SELECT 1 FROM users) THEN 'admin' ELSE 'member' END,
        CASE WHEN NOT EXISTS (SELECT 1 FROM users) THEN 'active' ELSE 'pending' END
      RETURNING id, email, name, role, status, created_at
    `;

    const user = inserted[0] as AuthUser;

    if (user.status === 'active') {
      const token = signSessionToken(user.id);
      setSessionCookie(req, res, token);
      return sendJson(res, 201, {
        user,
        autoLogin: true,
        message: '註冊成功！您是第一位註冊者，已自動成為管理員並登入。',
      });
    }

    return sendJson(res, 201, {
      user,
      autoLogin: false,
      message: '註冊成功！您的帳號目前為「待審核」，請等待管理員核准後即可登入。',
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : '註冊失敗，請稍後再試。';
    return sendJson(res, 500, { error: message });
  }
}
