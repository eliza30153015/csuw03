export interface ToolHistoryRecord<T = Record<string, unknown>> {
  id: string;
  tool_id: string;
  user_id: string;
  user_email: string | null;
  title: string;
  payload: T;
  created_at: string;
}

async function parseHistoryResponse<T>(res: Response): Promise<T> {
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `雲端紀錄請求失敗（狀態碼 ${res.status}）`);
  }
  return data;
}

/**
 * 儲存一筆工具運算紀錄至 Neon 雲端資料庫
 */
export async function saveToolHistory<T extends Record<string, unknown>>(
  toolId: string,
  title: string,
  payload: T
): Promise<ToolHistoryRecord<T>> {
  const res = await fetch('/api/history', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ toolId, title, payload }),
  });

  const data = await parseHistoryResponse<{ record: ToolHistoryRecord<T> }>(res);
  return data.record;
}

/**
 * 讀取目前使用者在指定工具的 Neon 雲端歷史紀錄
 */
export async function fetchToolHistory<T = Record<string, unknown>>(
  toolId: string,
  limit = 20
): Promise<ToolHistoryRecord<T>[]> {
  const params = new URLSearchParams({ toolId, limit: String(limit) });
  const res = await fetch(`/api/history?${params.toString()}`, {
    method: 'GET',
    credentials: 'include',
  });

  if (res.status === 401) {
    return [];
  }

  const data = await parseHistoryResponse<{ records: ToolHistoryRecord<T>[] }>(res);
  return data.records ?? [];
}

/**
 * 刪除指定的一筆 Neon 雲端歷史紀錄
 */
export async function deleteToolHistory(id: string): Promise<void> {
  const params = new URLSearchParams({ id });
  const res = await fetch(`/api/history?${params.toString()}`, {
    method: 'DELETE',
    credentials: 'include',
  });

  await parseHistoryResponse<{ ok: boolean }>(res);
}
