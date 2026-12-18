import { ensureSchema, getSql } from '../_lib/db.js';
import {
  getAuthenticatedUser,
  hashPassword,
  type AuthUser,
  type UserRole,
  type UserStatus,
} from '../_lib/auth.js';
import { readJsonBody, sendJson, type ApiRequest, type ApiResponse } from '../_lib/http.js';

interface UpdateUserBody {
  userId?: string;
  status?: UserStatus;
  role?: UserRole;
  name?: string;
  email?: string;
  password?: string;
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  try {
    const currentUser = await getAuthenticatedUser(req);
    if (!currentUser) {
      return sendJson(res, 401, { error: '請先登入系統。' });
    }
    if (currentUser.role !== 'admin') {
      return sendJson(res, 403, { error: '僅限管理員存取會員管理功能。' });
    }

    await ensureSchema();
    const sql = getSql();

    if (req.method === 'GET') {
      const users = await sql`
        SELECT id, email, name, role, status, created_at
        FROM users
        ORDER BY created_at ASC
      `;
      return sendJson(res, 200, { users });
    }

    if (req.method === 'PATCH') {
      const body = await readJsonBody<UpdateUserBody>(req);
      const userId = typeof body.userId === 'string' ? body.userId.trim() : '';

      if (!userId) {
        return sendJson(res, 400, { error: '缺少目標會員識別碼。' });
      }

      if (userId === currentUser.id) {
        if (body.status && body.status !== 'active') {
          return sendJson(res, 400, { error: '無法停用自己目前正在使用的管理員帳號。' });
        }
        if (body.role && body.role !== 'admin') {
          return sendJson(res, 400, { error: '無法移除自己的管理員權限。' });
        }
      }

      const existingRows = await sql`
        SELECT id, email, name, password_hash, role, status, created_at
        FROM users
        WHERE id = ${userId}
        LIMIT 1
      `;
      if (existingRows.length === 0) {
        return sendJson(res, 404, { error: '找不到指定的會員帳號。' });
      }

      const target = existingRows[0] as AuthUser & { password_hash: string };

      const nextName = typeof body.name === 'string' ? body.name.trim() : target.name;
      if (!nextName) {
        return sendJson(res, 400, { error: '姓名或暱稱不可空白。' });
      }

      let nextEmail = target.email;
      if (typeof body.email === 'string') {
        const cleanedEmail = body.email.trim().toLowerCase();
        if (!cleanedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanedEmail)) {
          return sendJson(res, 400, { error: '請輸入有效的電子郵件（Email）。' });
        }
        if (cleanedEmail !== target.email) {
          const dup = await sql`
            SELECT id FROM users WHERE email = ${cleanedEmail} AND id <> ${userId} LIMIT 1
          `;
          if (dup.length > 0) {
            return sendJson(res, 409, { error: '此電子郵件已被其他帳號使用。' });
          }
          nextEmail = cleanedEmail;
        }
      }

      let nextPasswordHash = target.password_hash;
      if (typeof body.password === 'string' && body.password.length > 0) {
        if (body.password.length < 6) {
          return sendJson(res, 400, { error: '新密碼長度至少需要 6 個字元。' });
        }
        nextPasswordHash = hashPassword(body.password);
      }

      const nextStatus: UserStatus =
        body.status === 'active' || body.status === 'disabled' || body.status === 'pending'
          ? body.status
          : target.status;
      const nextRole: UserRole =
        body.role === 'admin' || body.role === 'member' ? body.role : target.role;

      const updated = await sql`
        UPDATE users
        SET name = ${nextName},
            email = ${nextEmail},
            password_hash = ${nextPasswordHash},
            status = ${nextStatus},
            role = ${nextRole}
        WHERE id = ${userId}
        RETURNING id, email, name, role, status, created_at
      `;

      return sendJson(res, 200, { user: updated[0] });
    }

    return sendJson(res, 405, { error: '不支援的請求方法。' });
  } catch (err) {
    const message = err instanceof Error ? err.message : '會員管理操作失敗。';
    return sendJson(res, 500, { error: message });
  }
}
