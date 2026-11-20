-- 我的實驗室工具箱：Supabase 資料表與權限（RLS）設定
-- 請於 Supabase 後台的 SQL Editor 執行此腳本

create table if not exists public.tool_history (
  id uuid primary key default gen_random_uuid(),
  tool_id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  user_email text,
  title text not null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_tool_history_tool_user_created
  on public.tool_history (tool_id, user_id, created_at desc);

alter table public.tool_history enable row level security;

-- 僅限已登入的使用者讀取自己的歷史紀錄
create policy "Users can view their own tool history"
  on public.tool_history
  for select
  to authenticated
  using (auth.uid() = user_id);

-- 僅限已登入的使用者新增自己的歷史紀錄
create policy "Users can insert their own tool history"
  on public.tool_history
  for insert
  to authenticated
  with check (auth.uid() = user_id);

-- 僅限已登入的使用者刪除自己的歷史紀錄
create policy "Users can delete their own tool history"
  on public.tool_history
  for delete
  to authenticated
  using (auth.uid() = user_id);
