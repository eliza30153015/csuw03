import type { DataRow } from '../../lib/fileIO';

export interface ProcessedSample {
  sampleId: string;
  value: number;
}

/**
 * 純計算邏輯範例：將上傳的表格資料轉換為標準化數值結果
 * 建議所有科學計算（線性回歸、R²、RSD%、稀釋倍數等）都獨立寫在 logic.ts 中
 */
export function processTemplateRows(rows: DataRow[]): ProcessedSample[] {
  return rows.map((row, index) => {
    const rawValue = Number(row['數值'] ?? 0);
    if (Number.isNaN(rawValue)) {
      throw new Error(`第 ${index + 2} 列的「數值」欄位不是有效數字。`);
    }
    return {
      sampleId: String(row['樣品編號'] ?? `Sample-${index + 1}`),
      value: rawValue,
    };
  });
}
