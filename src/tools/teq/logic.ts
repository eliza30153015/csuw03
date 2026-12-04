import type { DataRow } from '../../lib/fileIO';

export interface TefEntry {
  congener: string;
  tef: number;
}

export interface TeqInputRow {
  rowIndex: number;
  sample: string;
  congener: string;
  concRaw: string;
  dlRaw: string;
  recoveryRaw: string | null;
}

export interface TeqDataset {
  fileName: string;
  hasRecoveryColumn: boolean;
  rows: TeqInputRow[];
}

export interface TeqCongenerResult {
  rowIndex: number;
  sample: string;
  congener: string;
  concRaw: string;
  concValue: number | null;
  isNd: boolean;
  dl: number | null;
  recovery: number | null;
  recoveryOutOfRange: boolean;
  tef: number | null;
  teqLB: number | null;
  teqMB: number | null;
  teqUB: number | null;
  mbSharePct: number | null;
  issues: string[];
  hasError: boolean;
}

export interface TeqSampleSummary {
  sample: string;
  totalRows: number;
  detectedCount: number;
  ndCount: number;
  totalConc: number;
  teqLB: number;
  teqMB: number;
  teqUB: number;
  recoveryFailCount: number;
  missingCongeners: string[];
  duplicateCongeners: string[];
  unmatchedCongeners: string[];
  errorCount: number;
  congeners: TeqCongenerResult[];
}

export interface TeqCalculationResult {
  samples: TeqSampleSummary[];
  totalRows: number;
  hasRecoveryColumn: boolean;
  recoveryFailTotal: number;
  errorTotal: number;
}

export interface TeqCalcOptions {
  recoveryMin: number;
  recoveryMax: number;
}

function normalizeKey(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

function findColumnHeader(headers: string[], candidates: string[]): string | null {
  const normalizedMap = new Map<string, string>();
  for (const h of headers) {
    normalizedMap.set(normalizeKey(h), h);
  }
  for (const candidate of candidates) {
    const found = normalizedMap.get(normalizeKey(candidate));
    if (found) return found;
  }
  return null;
}

function toTrimmedString(val: string | number | boolean | null | undefined): string {
  if (val === null || val === undefined) return '';
  return String(val).trim();
}

function parseFiniteNumber(raw: string): number | null {
  if (!raw) return null;
  const cleaned = raw.replace(/,/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

/**
 * 解析使用者上傳的自訂 TEF 對照表（需含 Congener 與 TEF 兩欄）
 */
export function parseTefRows(headers: string[], rows: DataRow[]): TefEntry[] {
  const congenerCol = findColumnHeader(headers, ['Congener', '同源物']);
  const tefCol = findColumnHeader(headers, ['TEF', 'WHO2005_TEF', 'WHO 2005 TEF']);

  const missing: string[] = [];
  if (!congenerCol) missing.push('Congener');
  if (!tefCol) missing.push('TEF');
  if (missing.length > 0) {
    throw new Error(`TEF 對照表缺少必要欄位：${missing.join('、')}`);
  }

  const entries: TefEntry[] = [];
  const seen = new Set<string>();

  for (const row of rows) {
    const congener = toTrimmedString(row[congenerCol!]);
    const tefRaw = toTrimmedString(row[tefCol!]);
    if (!congener && !tefRaw) continue;

    const tef = parseFiniteNumber(tefRaw);
    if (!congener || tef === null || tef < 0) {
      throw new Error(`TEF 對照表含有無效列（Congener="${congener}", TEF="${tefRaw}"），請確認數值大於或等於 0。`);
    }

    const key = normalizeKey(congener);
    if (seen.has(key)) {
      throw new Error(`TEF 對照表出現重複的同源物：${congener}`);
    }
    seen.add(key);
    entries.push({ congener, tef });
  }

  if (entries.length === 0) {
    throw new Error('TEF 對照表中沒有可讀取的有效資料列。');
  }

  return entries;
}

/**
 * 解析樣品檢測資料表（對應 doc/dioxin_congeners.csv 格式）
 */
export function parseDioxinDataset(
  fileName: string,
  headers: string[],
  rows: DataRow[]
): TeqDataset {
  const sampleCol = findColumnHeader(headers, ['Sample', '樣品編號', '樣品']);
  const congenerCol = findColumnHeader(headers, ['Congener', '同源物']);
  const concCol = findColumnHeader(headers, ['Conc (pg/g)', 'Conc', '濃度', '濃度 (pg/g)']);
  const dlCol = findColumnHeader(headers, ['DL (pg/g)', 'DL', 'LOD', 'LOD (pg/g)', '偵測極限']);
  const recoveryCol = findColumnHeader(headers, [
    '13C Recovery (%)',
    '13C Recovery',
    'Recovery (%)',
    'Recovery',
    '回收率 (%)',
    '回收率',
  ]);

  const missing: string[] = [];
  if (!sampleCol) missing.push('Sample');
  if (!congenerCol) missing.push('Congener');
  if (!concCol) missing.push('Conc (pg/g)');
  if (!dlCol) missing.push('DL (pg/g)');

  if (missing.length > 0) {
    throw new Error(`樣品檔缺少必要欄位：${missing.join('、')}`);
  }

  const parsedRows: TeqInputRow[] = [];
  rows.forEach((row, idx) => {
    const sample = toTrimmedString(row[sampleCol!]);
    const congener = toTrimmedString(row[congenerCol!]);
    const concRaw = toTrimmedString(row[concCol!]);
    const dlRaw = toTrimmedString(row[dlCol!]);
    const recoveryRaw = recoveryCol ? toTrimmedString(row[recoveryCol]) : null;

    // 略過全空白列
    if (!sample && !congener && !concRaw && !dlRaw) return;

    parsedRows.push({
      rowIndex: idx + 2, // 含標題列，對應試算表列號
      sample: sample || '(未填樣品編號)',
      congener: congener || '(未填同源物)',
      concRaw,
      dlRaw,
      recoveryRaw,
    });
  });

  if (parsedRows.length === 0) {
    throw new Error('樣品檔中沒有可讀取的資料列。');
  }

  return {
    fileName,
    hasRecoveryColumn: Boolean(recoveryCol),
    rows: parsedRows,
  };
}

/**
 * 核心純計算函式：計算各樣品 LB / MB / UB TEQ、貢獻佔比與品管狀態
 */
export function calculateTeq(
  dataset: TeqDataset,
  tefTable: TefEntry[],
  options: TeqCalcOptions
): TeqCalculationResult {
  const tefMap = new Map<string, TefEntry>();
  for (const item of tefTable) {
    tefMap.set(normalizeKey(item.congener), item);
  }

  const sampleOrder: string[] = [];
  const sampleGroups = new Map<string, TeqInputRow[]>();

  for (const row of dataset.rows) {
    if (!sampleGroups.has(row.sample)) {
      sampleOrder.push(row.sample);
      sampleGroups.set(row.sample, []);
    }
    sampleGroups.get(row.sample)!.push(row);
  }

  let recoveryFailTotal = 0;
  let errorTotal = 0;

  const samples: TeqSampleSummary[] = sampleOrder.map((sampleName) => {
    const groupRows = sampleGroups.get(sampleName) ?? [];
    const seenCongeners = new Set<string>();
    const duplicateCongenersSet = new Set<string>();
    const unmatchedCongenersSet = new Set<string>();

    let detectedCount = 0;
    let ndCount = 0;
    let totalConc = 0;
    let teqLB = 0;
    let teqMB = 0;
    let teqUB = 0;
    let recoveryFailCount = 0;
    let errorCount = 0;

    const congenerResults: TeqCongenerResult[] = groupRows.map((row) => {
      const issues: string[] = [];
      let hasError = false;

      const normCongener = normalizeKey(row.congener);
      const tefEntry = tefMap.get(normCongener) ?? null;

      if (seenCongeners.has(normCongener)) {
        duplicateCongenersSet.add(tefEntry ? tefEntry.congener : row.congener);
        issues.push('重複同源物');
      }
      seenCongeners.add(normCongener);

      if (!tefEntry) {
        unmatchedCongenersSet.add(row.congener);
        issues.push('未對應到 TEF 表');
        hasError = true;
      }

      const dlNum = parseFiniteNumber(row.dlRaw);
      const dl = dlNum !== null && dlNum >= 0 ? dlNum : null;

      const isNd = /^nd$/i.test(row.concRaw);
      let concValue: number | null = null;

      if (!isNd) {
        const parsedConc = parseFiniteNumber(row.concRaw);
        if (parsedConc === null || parsedConc < 0) {
          issues.push(`濃度格式無效 (${row.concRaw || '空白'})`);
          hasError = true;
        } else {
          concValue = parsedConc;
        }
      } else if (dl === null) {
        issues.push('ND 但缺少有效 DL');
        hasError = true;
      }

      // 回收率品管檢查（超標僅標註提醒，仍照常納入 TEQ 計算）
      let recovery: number | null = null;
      let recoveryOutOfRange = false;
      if (dataset.hasRecoveryColumn && row.recoveryRaw !== null && row.recoveryRaw !== '') {
        const parsedRec = parseFiniteNumber(row.recoveryRaw);
        if (parsedRec === null) {
          issues.push(`回收率格式無效 (${row.recoveryRaw})`);
        } else {
          recovery = parsedRec;
          if (recovery < options.recoveryMin || recovery > options.recoveryMax) {
            recoveryOutOfRange = true;
            recoveryFailCount += 1;
            recoveryFailTotal += 1;
            issues.push(`回收率超出 ${options.recoveryMin}–${options.recoveryMax}%`);
          }
        }
      }

      let rowTeqLB: number | null = null;
      let rowTeqMB: number | null = null;
      let rowTeqUB: number | null = null;

      if (!hasError && tefEntry) {
        if (isNd && dl !== null) {
          ndCount += 1;
          rowTeqLB = 0;
          rowTeqMB = 0.5 * dl * tefEntry.tef;
          rowTeqUB = dl * tefEntry.tef;
        } else if (concValue !== null) {
          detectedCount += 1;
          totalConc += concValue;
          const val = concValue * tefEntry.tef;
          rowTeqLB = val;
          rowTeqMB = val;
          rowTeqUB = val;
        }

        if (rowTeqLB !== null) teqLB += rowTeqLB;
        if (rowTeqMB !== null) teqMB += rowTeqMB;
        if (rowTeqUB !== null) teqUB += rowTeqUB;
      } else {
        errorCount += 1;
        errorTotal += 1;
      }

      return {
        rowIndex: row.rowIndex,
        sample: row.sample,
        congener: tefEntry ? tefEntry.congener : row.congener,
        concRaw: row.concRaw,
        concValue,
        isNd,
        dl,
        recovery,
        recoveryOutOfRange,
        tef: tefEntry ? tefEntry.tef : null,
        teqLB: rowTeqLB,
        teqMB: rowTeqMB,
        teqUB: rowTeqUB,
        mbSharePct: null,
        issues,
        hasError,
      };
    });

    // 計算各同源物對 MB TEQ 之貢獻佔比 (%)
    for (const item of congenerResults) {
      if (item.teqMB !== null) {
        item.mbSharePct = teqMB > 0 ? (item.teqMB / teqMB) * 100 : 0;
      }
    }

    const missingCongeners = tefTable
      .filter((entry) => !seenCongeners.has(normalizeKey(entry.congener)))
      .map((entry) => entry.congener);

    return {
      sample: sampleName,
      totalRows: groupRows.length,
      detectedCount,
      ndCount,
      totalConc,
      teqLB,
      teqMB,
      teqUB,
      recoveryFailCount,
      missingCongeners,
      duplicateCongeners: Array.from(duplicateCongenersSet),
      unmatchedCongeners: Array.from(unmatchedCongenersSet),
      errorCount,
      congeners: congenerResults,
    };
  });

  return {
    samples,
    totalRows: dataset.rows.length,
    hasRecoveryColumn: dataset.hasRecoveryColumn,
    recoveryFailTotal,
    errorTotal,
  };
}

export function formatNum(value: number | null, decimals: number): string {
  if (value === null || !Number.isFinite(value)) return '—';
  return value.toFixed(decimals);
}

function roundNum(value: number | null, decimals: number): number | string {
  if (value === null || !Number.isFinite(value)) return '';
  return Number(value.toFixed(decimals));
}

export function buildSummaryExportRows(
  result: TeqCalculationResult,
  decimals: number
): DataRow[] {
  return result.samples.map((s) => {
    const notes: string[] = [];
    if (s.recoveryFailCount > 0) notes.push(`回收率異常 ${s.recoveryFailCount} 筆`);
    if (s.missingCongeners.length > 0) notes.push(`缺少 ${s.missingCongeners.length} 種同源物`);
    if (s.duplicateCongeners.length > 0) notes.push(`重複同源物：${s.duplicateCongeners.join(', ')}`);
    if (s.unmatchedCongeners.length > 0) notes.push(`未對應 TEF：${s.unmatchedCongeners.join(', ')}`);
    if (s.errorCount > 0) notes.push(`資料異常 ${s.errorCount} 筆`);

    return {
      樣品編號: s.sample,
      總筆數: s.totalRows,
      檢出筆數: s.detectedCount,
      ND筆數: s.ndCount,
      '總實測濃度 (pg/g)': roundNum(s.totalConc, decimals),
      'LB TEQ (pg TEQ/g)': roundNum(s.teqLB, decimals),
      'MB TEQ (pg TEQ/g)': roundNum(s.teqMB, decimals),
      'UB TEQ (pg TEQ/g)': roundNum(s.teqUB, decimals),
      回收率異常筆數: s.recoveryFailCount,
      品管狀態與備註: notes.length > 0 ? notes.join('；') : '正常',
    };
  });
}

export function buildDetailExportRows(
  result: TeqCalculationResult,
  decimals: number
): DataRow[] {
  const rows: DataRow[] = [];
  for (const s of result.samples) {
    for (const c of s.congeners) {
      rows.push({
        樣品編號: c.sample,
        Congener: c.congener,
        'Conc (pg/g)': c.isNd ? 'ND' : c.concValue !== null ? c.concValue : c.concRaw,
        'DL (pg/g)': c.dl !== null ? c.dl : '',
        '13C Recovery (%)': c.recovery !== null ? c.recovery : '',
        回收率判定: c.recovery === null ? '' : c.recoveryOutOfRange ? '異常' : '合格',
        TEF: c.tef !== null ? c.tef : '',
        'LB TEQ (pg TEQ/g)': roundNum(c.teqLB, decimals),
        'MB TEQ (pg TEQ/g)': roundNum(c.teqMB, decimals),
        'UB TEQ (pg TEQ/g)': roundNum(c.teqUB, decimals),
        'MB TEQ 貢獻佔比 (%)': roundNum(c.mbSharePct, 2),
        備註: c.issues.join('；'),
      });
    }
  }
  return rows;
}
