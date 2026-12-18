import { getAuthenticatedUser } from '../_lib/auth.js';
import { sendJson, type ApiRequest, type ApiResponse } from '../_lib/http.js';

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'GET') {
    return sendJson(res, 405, { error: '不支援的請求方法。' });
  }

  try {
    const user = await getAuthenticatedUser(req);
    if (!user) {
      return sendJson(res, 200, { user: null });
    }
    return sendJson(res, 200, { user });
  } catch (err) {
    const message = err instanceof Error ? err.message : '無法驗證登入狀態。';
    return sendJson(res, 500, { error: message });
  }
}
