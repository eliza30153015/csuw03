import { ensureSchema, getSql } from './_lib/db.js';
import { getAuthenticatedUser } from './_lib/auth.js';
import {
  getQueryParam,
  readJsonBody,
  sendJson,
  type ApiRequest,
  type ApiResponse,
} from './_lib/http.js';

interface CreateHistoryBody {
  toolId?: string;
  title?: string;
  payload?: Record<string, unknown>;
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  try {
    const currentUser = await getAuthenticatedUser(req);
    if (!currentUser) {
      return sendJson(res, 401, { error: '請先登入系統後再操作雲端紀錄。' });
    }

    await ensureSchema();
    const sql = getSql();

    if (req.method === 'GET') {
      const toolId = getQueryParam(req, 'toolId')?.trim() ?? '';
      const rawLimit = Number(getQueryParam(req, 'limit') ?? '20');
      const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(Math.trunc(rawLimit), 1), 100) : 20;

      if (!toolId) {
        return sendJson(res, 400, { error: '缺少 toolId 參數。' });
      }

      const records = await sql`
        SELECT id, tool_id, user_id, user_email, title, payload, created_at
        FROM tool_history
        WHERE tool_id = ${toolId} AND user_id = ${currentUser.id}
        ORDER BY created_at DESC
        LIMIT ${limit}
      `;
      return sendJson(res, 200, { records });
    }

    if (req.method === 'POST') {
      const body = await readJsonBody<CreateHistoryBody>(req);
      const toolId = typeof body.toolId === 'string' ? body.toolId.trim() : '';
      const title = typeof body.title === 'string' ? body.title.trim() : '';
      const payload = body.payload && typeof body.payload === 'object' ? body.payload : {};

      if (!toolId || !title) {
        return sendJson(res, 400, { error: '缺少紀錄工具識別碼或標題。' });
      }

      const inserted = await sql`
        INSERT INTO tool_history (tool_id, user_id, user_email, title, payload)
        VALUES (${toolId}, ${currentUser.id}, ${currentUser.email}, ${title}, ${JSON.stringify(payload)}::jsonb)
        RETURNING id, tool_id, user_id, user_email, title, payload, created_at
      `;

      return sendJson(res, 201, { record: inserted[0] });
    }

    if (req.method === 'DELETE') {
      const id = getQueryParam(req, 'id')?.trim() ?? '';
      if (!id) {
        return sendJson(res, 400, { error: '缺少欲刪除的紀錄 ID。' });
      }

      await sql`
        DELETE FROM tool_history
        WHERE id = ${id} AND user_id = ${currentUser.id}
      `;
      return sendJson(res, 200, { ok: true });
    }

    return sendJson(res, 405, { error: '不支援的請求方法。' });
  } catch (err) {
    const message = err instanceof Error ? err.message : '雲端歷史紀錄操作失敗。';
    return sendJson(res, 500, { error: message });
  }
}
