import { supabase } from './supabase';

export interface ToolHistoryRecord<T = Record<string, unknown>> {
  id: string;
  tool_id: string;
  user_id: string;
  user_email: string | null;
  title: string;
  payload: T;
  created_at: string;
}

/**
 * 儲存一筆工具運算紀錄至雲端資料庫
 */
export async function saveToolHistory<T extends Record<string, unknown>>(
  toolId: string,
  title: string,
  payload: T
): Promise<ToolHistoryRecord<T>> {
  if (!supabase) {
    throw new Error('尚未設定 Supabase 連線，無法儲存雲端紀錄。');
  }

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    throw new Error('請先登入授權帳號後再儲存紀錄。');
  }

  const { data, error } = await supabase
    .from('tool_history')
    .insert({
      tool_id: toolId,
      user_id: user.id,
      user_email: user.email ?? null,
      title,
      payload,
    })
    .select()
    .single();

  if (error) {
    throw new Error(`儲存雲端紀錄失敗：${error.message}`);
  }

  return data as ToolHistoryRecord<T>;
}

/**
 * 讀取目前使用者在指定工具的雲端歷史紀錄
 */
export async function fetchToolHistory<T = Record<string, unknown>>(
  toolId: string,
  limit = 20
): Promise<ToolHistoryRecord<T>[]> {
  if (!supabase) {
    return [];
  }

  const { data, error } = await supabase
    .from('tool_history')
    .select('*')
    .eq('tool_id', toolId)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) {
    throw new Error(`讀取雲端紀錄失敗：${error.message}`);
  }

  return (data ?? []) as ToolHistoryRecord<T>[];
}

/**
 * 刪除指定的一筆雲端歷史紀錄
 */
export async function deleteToolHistory(id: string): Promise<void> {
  if (!supabase) {
    throw new Error('尚未設定 Supabase 連線。');
  }

  const { error } = await supabase.from('tool_history').delete().eq('id', id);

  if (error) {
    throw new Error(`刪除紀錄失敗：${error.message}`);
  }
}
