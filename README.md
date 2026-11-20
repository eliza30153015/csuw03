# 我的實驗室工具箱

依照 [SPEC.md](./SPEC.md) 建置的實驗室內部網頁工具箱。

## 1. 初次設定（Supabase 與環境變數）

1. 在 [Supabase](https://supabase.com/) 建立新專案。
2. 於 Supabase 後台 **SQL Editor** 執行 `supabase/schema.sql`，建立 `tool_history` 資料表與 RLS 權限規則。
3. 於 Supabase 後台 **Authentication → Providers → Email** 關閉公開註冊（僅由管理員在後台 **Users** 頁面邀請或新增實驗室同事帳號）。
4. 複製 `.env.example` 為 `.env`，填入你的 `VITE_SUPABASE_URL` 與 `VITE_SUPABASE_ANON_KEY`。

## 2. 本機啟動

```bash
npm install
npm run dev
```

## 3. 之後每週新增小工具時要改哪裡？

1. **建立工具資料夾**：複製 `src/tools/_template/` 成新資料夾（例如 `src/tools/icp-ms-calibration/`），撰寫純計算邏輯（`logic.ts`）與介面元件。
2. **註冊工具**：打開 `src/tools/registry.ts`，將新工具 `import` 並加入 `TOOLS` 陣列中。
   - 首頁文字列表與網址路由會自動產生，且自動受全站登入保護。
