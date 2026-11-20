import type { DataRow } from '../../lib/fileIO';

export interface PesticideLimit {
  analyte: string;
  limitMgKg: number;
  loqMgKg: number;
}

export interface BatchDataset {
  fileName: string;
  headers: string[];
  rows: DataRow[];
}

export type MergeStatus = '超標' | '合格' | '合格 (<LOQ)' | '異常';

export interface MergedResultRow {
  id: string;
  batchFile: string;
  sampleId: string;
  matrix: string;
  analyte: string;
  rawConcText: string;
  concNum: number | null;
  limitMgKg: number | null;
  loqMgKg: number | null;
  exceedRatio: number | null;
  status: MergeStatus;
  statusDetail: string;
}

export interface BatchProcessSummary {
  fileName: string;
  rowCount: number;
  errorMessage?: string;
}

export const DEFAULT_PESTICIDE_LIMITS: PesticideLimit[] = [
  { analyte: 'Carbofuran', limitMgKg: 0.02, loqMgKg: 0.01 },
  { analyte: 'Imidacloprid', limitMgKg: 0.5, loqMgKg: 0.01 },
  { analyte: 'Acetamiprid', limitMgKg: 0.2, loqMgKg: 0.01 },
  { analyte: 'Chlorpyrifos', limitMgKg: 0.05, loqMgKg: 0.01 },
  { analyte: 'Fipronil', limitMgKg: 0.005, loqMgKg: 0.01 },
];

const HEADER_ALIASES = {
  sampleId: ['sample id', 'sampleid', '樣品編號'],
  matrix: ['matrix', '基質'],
  analyte: ['analyte', '化合物', '農藥名稱'],
  conc: ['calc conc (mg/kg)', 'conc. mg/kg', 'conc (mg/kg)', '檢出濃度'],
};

function cleanText(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value).trim();
}

function findColumnHeader(headers: string[], aliases: string[]): string | null {
  for (const header of headers) {
    const normalized = header.trim().toLowerCase();
    if (aliases.includes(normalized)) {
      return header;
    }
  }
  return null;
}

/**
 * 解析自訂容許量對照表（pesticide_limits.csv）
 */
export function parseLimitsRows(headers: string[], rows: DataRow[]): PesticideLimit[] {
  const analyteCol = findColumnHeader(headers, ['analyte', '化合物', '農藥名稱']);
  const limitCol = findColumnHeader(headers, ['示範容許量 (mg/kg)', '容許量 (mg/kg)', '容許量', 'mrl']);
  const loqCol = findColumnHeader(headers, ['loq (mg/kg)', 'loq']);

  if (!analyteCol || !limitCol || !loqCol) {
    throw new Error('容許量對照表缺少必要欄位（需包含 Analyte、示範容許量 (mg/kg)、LOQ (mg/kg)）。');
  }

  const parsed: PesticideLimit[] = [];
  rows.forEach((row, index) => {
    const analyte = cleanText(row[analyteCol]);
    const limitNum = Number(cleanText(row[limitCol]));
    const loqNum = Number(cleanText(row[loqCol]));

    if (!analyte || Number.isNaN(limitNum) || limitNum <= 0 || Number.isNaN(loqNum) || loqNum < 0) {
      throw new Error(`容許量對照表第 ${index + 2} 列數值格式不正確。`);
    }

    parsed.push({
      analyte,
      limitMgKg: limitNum,
      loqMgKg: loqNum,
    });
  });

  if (parsed.length === 0) {
    throw new Error('容許量對照表沒有任何有效資料。');
  }

  return parsed;
}

/**
 * 彙整多批次檔案並依容許量對照表判定超標與異常
 */
export function mergeBatches(
  batches: BatchDataset[],
  limits: PesticideLimit[]
): {
  mergedRows: MergedResultRow[];
  exceededRows: MergedResultRow[];
  batchSummaries: BatchProcessSummary[];
} {
  const limitsMap = new Map<string, PesticideLimit>();
  for (const item of limits) {
    limitsMap.set(item.analyte.trim().toLowerCase(), item);
  }

  const mergedRows: MergedResultRow[] = [];
  const batchSummaries: BatchProcessSummary[] = [];

  for (const batch of batches) {
    const sampleIdCol = findColumnHeader(batch.headers, HEADER_ALIASES.sampleId);
    const matrixCol = findColumnHeader(batch.headers, HEADER_ALIASES.matrix);
    const analyteCol = findColumnHeader(batch.headers, HEADER_ALIASES.analyte);
    const concCol = findColumnHeader(batch.headers, HEADER_ALIASES.conc);

    const missingFields: string[] = [];
    if (!sampleIdCol) missingFields.push('樣品編號 (Sample ID / SampleID)');
    if (!matrixCol) missingFields.push('基質 (Matrix / 基質)');
    if (!analyteCol) missingFields.push('農藥名稱 (Analyte / 化合物)');
    if (!concCol) missingFields.push('檢出濃度 (Calc Conc (mg/kg) / Conc. mg/kg)');

    if (missingFields.length > 0) {
      batchSummaries.push({
        fileName: batch.fileName,
        rowCount: 0,
        errorMessage: `已跳過，缺少必要欄位：${missingFields.join('、')}`,
      });
      continue;
    }

    batch.rows.forEach((row, index) => {
      const sampleId = cleanText(row[sampleIdCol!]);
      const matrix = cleanText(row[matrixCol!]);
      const rawAnalyte = cleanText(row[analyteCol!]);
      const rawConcText = cleanText(row[concCol!]);

      const limitInfo = limitsMap.get(rawAnalyte.toLowerCase());
      const canonicalAnalyte = limitInfo ? limitInfo.analyte : rawAnalyte;
      const limitMgKg = limitInfo ? limitInfo.limitMgKg : null;
      const loqMgKg = limitInfo ? limitInfo.loqMgKg : null;

      let status: MergeStatus = '合格';
      let statusDetail = '合格';
      let concNum: number | null = null;
      let exceedRatio: number | null = null;

      if (rawConcText.toUpperCase() === '<LOQ') {
        status = '合格 (<LOQ)';
        statusDetail = '合格 (<LOQ)';
      } else if (rawConcText === '') {
        status = '異常';
        statusDetail = '異常：檢出濃度缺值';
      } else {
        const parsedNum = Number(rawConcText);
        if (!Number.isFinite(parsedNum)) {
          status = '異常';
          statusDetail = `異常：濃度「${rawConcText}」非有效數值`;
        } else {
          concNum = parsedNum;
          if (!limitInfo) {
            status = '異常';
            statusDetail = `異常：對照表未定義「${rawAnalyte}」容許量`;
          } else if (parsedNum > limitInfo.limitMgKg) {
            status = '超標';
            exceedRatio = parsedNum / limitInfo.limitMgKg;
            statusDetail = `超標（${exceedRatio.toFixed(2)} 倍）`;
          } else {
            status = '合格';
            statusDetail = '合格';
          }
        }
      }

      mergedRows.push({
        id: `${batch.fileName}-${index}`,
        batchFile: batch.fileName,
        sampleId,
        matrix,
        analyte: canonicalAnalyte,
        rawConcText,
        concNum,
        limitMgKg,
        loqMgKg,
        exceedRatio,
        status,
        statusDetail,
      });
    });

    batchSummaries.push({
      fileName: batch.fileName,
      rowCount: batch.rows.length,
    });
  }

  const exceededRows = mergedRows.filter((r) => r.status === '超標');

  return { mergedRows, exceededRows, batchSummaries };
}

export function buildMergedExportRows(rows: MergedResultRow[]): DataRow[] {
  return rows.map((r) => ({
    來源批次: r.batchFile,
    樣品編號: r.sampleId,
    基質: r.matrix,
    農藥名稱: r.analyte,
    '檢出濃度 (mg/kg)': r.rawConcText,
    '示範容許量 (mg/kg)': r.limitMgKg ?? '',
    'LOQ (mg/kg)': r.loqMgKg ?? '',
    判定結果: r.statusDetail,
  }));
}

export function buildExceededExportRows(rows: MergedResultRow[]): DataRow[] {
  return rows.map((r) => ({
    來源批次: r.batchFile,
    樣品編號: r.sampleId,
    基質: r.matrix,
    農藥名稱: r.analyte,
    '檢出濃度 (mg/kg)': r.rawConcText,
    '示範容許量 (mg/kg)': r.limitMgKg ?? '',
    'LOQ (mg/kg)': r.loqMgKg ?? '',
    超標倍數: r.exceedRatio !== null ? Number(r.exceedRatio.toFixed(2)) : '',
  }));
}
