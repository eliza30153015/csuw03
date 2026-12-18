import { clearSessionCookie } from '../_lib/auth.js';
import { sendJson, type ApiRequest, type ApiResponse } from '../_lib/http.js';

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: '不支援的請求方法。' });
  }

  clearSessionCookie(req, res);
  return sendJson(res, 200, { ok: true });
}
