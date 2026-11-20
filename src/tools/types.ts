import type { ComponentType } from 'react';

export interface LabTool {
  /** 唯一識別碼，同時作為雲端歷史紀錄的 tool_id 與網址路徑 */
  id: string;
  /** 工具中文名稱（顯示於極簡文字列表與工具頁標題） */
  name: string;
  /** 一句話說明工具用途 */
  description: string;
  /** 工具主頁面元件 */
  component: ComponentType;
}
