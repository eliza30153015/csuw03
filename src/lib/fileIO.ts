import Papa from 'papaparse';
import * as XLSX from 'xlsx';

export type DataRow = Record<string, string | number | boolean | null>;

export interface ParseResult {
  headers: string[];
  rows: DataRow[];
  fileName: string;
}

/**
 * 解析上傳的 Excel (.xlsx / .xls) 或 CSV (.csv) 檔案
 */
export async function parseSpreadsheetFile(
  file: File,
  requiredColumns: string[] = []
): Promise<ParseResult> {
  const lowerName = file.name.toLowerCase();
  const isCsv = lowerName.endsWith('.csv');
  const isExcel = lowerName.endsWith('.xlsx') || lowerName.endsWith('.xls');

  if (!isCsv && !isExcel) {
    throw new Error('不支援的檔案格式，請上傳 .xlsx、.xls 或 .csv 檔案。');
  }

  let rows: DataRow[] = [];
  let headers: string[] = [];

  if (isCsv) {
    const text = await file.text();
    const parsed = Papa.parse<DataRow>(text, {
      header: true,
      skipEmptyLines: true,
      dynamicTyping: true,
    });

    if (parsed.errors.length > 0 && parsed.data.length === 0) {
      throw new Error(`CSV 解析失敗：${parsed.errors[0].message}`);
    }

    rows = parsed.data;
    headers = parsed.meta.fields ?? [];
  } else {
    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(buffer, { type: 'array' });
    const firstSheetName = workbook.SheetNames[0];

    if (!firstSheetName) {
      throw new Error('Excel 檔案中找不到任何工作表。');
    }

    const sheet = workbook.Sheets[firstSheetName];
    rows = XLSX.utils.sheet_to_json<DataRow>(sheet, { defval: null });

    if (rows.length > 0) {
      headers = Object.keys(rows[0]);
    }
  }

  if (rows.length === 0) {
    throw new Error('檔案中沒有可讀取的資料列，請確認內容後再試一次。');
  }

  if (requiredColumns.length > 0) {
    const missing = requiredColumns.filter((col) => !headers.includes(col));
    if (missing.length > 0) {
      throw new Error(`檔案缺少必要欄位：${missing.join('、')}`);
    }
  }

  return {
    headers,
    rows,
    fileName: file.name,
  };
}

/**
 * 將資料列匯出為 Excel (.xlsx) 檔案並觸發下載
 */
export function exportToXlsx(rows: DataRow[], fileName: string, sheetName = '結果'): void {
  const safeName = fileName.endsWith('.xlsx') ? fileName : `${fileName}.xlsx`;
  const worksheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);
  XLSX.writeFile(workbook, safeName);
}

/**
 * 將多個資料表匯出為單一 Excel (.xlsx) 多工作表檔案並觸發下載
 */
export function exportMultiSheetXlsx(
  sheets: Array<{ name: string; rows: DataRow[] }>,
  fileName: string
): void {
  const safeName = fileName.endsWith('.xlsx') ? fileName : `${fileName}.xlsx`;
  const workbook = XLSX.utils.book_new();
  for (const sheet of sheets) {
    const worksheet = XLSX.utils.json_to_sheet(sheet.rows);
    XLSX.utils.book_append_sheet(workbook, worksheet, sheet.name);
  }
  XLSX.writeFile(workbook, safeName);
}

/**
 * 將資料列匯出為 CSV (.csv) 檔案並觸發下載（含 UTF-8 BOM 以利 Excel 正確開啟中文）
 */
export function exportToCsv(rows: DataRow[], fileName: string): void {
  const safeName = fileName.endsWith('.csv') ? fileName : `${fileName}.csv`;
  const csv = Papa.unparse(rows);
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = safeName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
