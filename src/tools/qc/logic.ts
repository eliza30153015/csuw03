import type { DataRow } from '../../lib/fileIO';

export const BASELINE_TARGET_COUNT = 20;

export interface QcInputRow {
  rowIndex: number;
  date: string;
  dateSortKey: number | null;
  qcSample: string;
  element: string;
  recoveryRaw: string;
  recovery: number | null;
  errorReason: string | null;
}

export interface QcDataset {
  fileName: string;
  rows: QcInputRow[];
}

export type QcPointStatus = 'normal' | 'warning' | 'out_of_control';

export interface QcEvaluatedPoint {
  seq: number; // 1-based sequence within valid group points
  rowIndex: number;
  date: string;
  qcSample: string;
  element: string;
  recovery: number;
  phase: 'baseline' | 'monitor';
  zScore: number | null;
  status: QcPointStatus;
  rules: string[];
}

export interface QcGroupResult {
  groupKey: string;
  label: string;
  qcSample: string;
  element: string;
  validPoints: QcEvaluatedPoint[];
  invalidRows: QcInputRow[];
  hasEnoughData: boolean;
  baselineCount: number;
  isBaselineShort: boolean;
  cl: number | null;
  sd: number | null;
  uwl: number | null;
  lwl: number | null;
  ucl: number | null;
  lcl: number | null;
  outOfControlCount: number;
  warningCount: number;
  trendRuleCount: number;
}

function normalizeKey(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

function findColumnHeader(headers: string[], candidates: string[]): string | null {
  const map = new Map<string, string>();
  for (const h of headers) {
    map.set(normalizeKey(h), h);
  }
  for (const c of candidates) {
    const hit = map.get(normalizeKey(c));
    if (hit) return hit;
  }
  return null;
}

function formatExcelSerialDate(serial: number): string {
  // Excel epoch: 1899-12-30
  const utcMs = Math.round((serial - 25569) * 86400 * 1000);
  const d = new Date(utcMs);
  if (Number.isNaN(d.getTime())) return String(serial);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseDateCell(raw: string | number | boolean | null | undefined): {
  display: string;
  sortKey: number | null;
} {
  if (raw === null || raw === undefined) return { display: '', sortKey: null };

  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 20000 && raw < 80000) {
    const formatted = formatExcelSerialDate(raw);
    const ts = Date.parse(formatted);
    return { display: formatted, sortKey: Number.isFinite(ts) ? ts : null };
  }

  const text = String(raw).trim();
  if (!text) return { display: '', sortKey: null };

  const normalized = text.replace(/\//g, '-');
  const ts = Date.parse(normalized);
  return {
    display: text,
    sortKey: Number.isFinite(ts) ? ts : null,
  };
}

function parseFiniteNumber(raw: string): number | null {
  if (!raw) return null;
  const cleaned = raw.replace(/,/g, '').replace(/%$/, '').trim();
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

/**
 * 解析 QC 品管回收率檔案（對應 doc/lcs_pb_recovery.csv 格式）
 */
export function parseQcDataset(
  fileName: string,
  headers: string[],
  rows: DataRow[]
): QcDataset {
  const dateCol = findColumnHeader(headers, ['Date', '日期', '檢測日期', '分析日期']);
  const qcSampleCol = findColumnHeader(headers, ['QC Sample', 'QC', '品管樣品', '品管類型']);
  const elementCol = findColumnHeader(headers, ['Element', '元素', '項目', '分析項目', '待測物']);
  const recoveryCol = findColumnHeader(headers, [
    'Recovery (%)',
    'Recovery',
    '回收率 (%)',
    '回收率',
  ]);

  const missing: string[] = [];
  if (!dateCol) missing.push('Date');
  if (!recoveryCol) missing.push('Recovery (%)');
  if (missing.length > 0) {
    throw new Error(`檔案缺少必要欄位：${missing.join('、')}`);
  }

  const parsedRows: QcInputRow[] = [];

  rows.forEach((row, idx) => {
    const dateParsed = parseDateCell(row[dateCol!]);
    const qcSample = qcSampleCol ? String(row[qcSampleCol] ?? '').trim() || 'QC' : 'QC';
    const element = elementCol ? String(row[elementCol] ?? '').trim() || '未分類' : '未分類';
    const recoveryRaw =
      row[recoveryCol!] === null || row[recoveryCol!] === undefined
        ? ''
        : String(row[recoveryCol!]).trim();

    // 略過全空列
    if (!dateParsed.display && !recoveryRaw) return;

    const recovery = parseFiniteNumber(recoveryRaw);
    let errorReason: string | null = null;
    if (!dateParsed.display) {
      errorReason = '缺少日期';
    } else if (recovery === null) {
      errorReason = `回收率非有效數值 (${recoveryRaw || '空白'})`;
    }

    parsedRows.push({
      rowIndex: idx + 2,
      date: dateParsed.display || '(未填日期)',
      dateSortKey: dateParsed.sortKey,
      qcSample,
      element,
      recoveryRaw,
      recovery,
      errorReason,
    });
  });

  if (parsedRows.length === 0) {
    throw new Error('檔案中沒有可讀取的品管資料列。');
  }

  return { fileName, rows: parsedRows };
}

/**
 * 依 QC Sample + Element 分組並計算前 20 筆基準線與四項異常規則
 */
export function evaluateQcGroups(dataset: QcDataset): QcGroupResult[] {
  const groupOrder: string[] = [];
  const groupMap = new Map<string, QcInputRow[]>();

  for (const row of dataset.rows) {
    const key = `${row.qcSample}::${row.element}`;
    if (!groupMap.has(key)) {
      groupOrder.push(key);
      groupMap.set(key, []);
    }
    groupMap.get(key)!.push(row);
  }

  return groupOrder.map((groupKey) => {
    const allRows = groupMap.get(groupKey) ?? [];
    const qcSample = allRows[0]?.qcSample ?? 'QC';
    const element = allRows[0]?.element ?? '未分類';
    const label = `${qcSample} — ${element}`;

    const invalidRows = allRows.filter((r) => r.errorReason !== null || r.recovery === null);
    const validRaw = allRows
      .filter((r) => r.errorReason === null && r.recovery !== null)
      .slice()
      .sort((a, b) => {
        if (a.dateSortKey !== null && b.dateSortKey !== null && a.dateSortKey !== b.dateSortKey) {
          return a.dateSortKey - b.dateSortKey;
        }
        return a.rowIndex - b.rowIndex;
      });

    if (validRaw.length < 2) {
      const points: QcEvaluatedPoint[] = validRaw.map((r, idx) => ({
        seq: idx + 1,
        rowIndex: r.rowIndex,
        date: r.date,
        qcSample: r.qcSample,
        element: r.element,
        recovery: r.recovery!,
        phase: 'baseline',
        zScore: null,
        status: 'normal',
        rules: [],
      }));

      return {
        groupKey,
        label,
        qcSample,
        element,
        validPoints: points,
        invalidRows,
        hasEnoughData: false,
        baselineCount: validRaw.length,
        isBaselineShort: true,
        cl: validRaw.length === 1 ? validRaw[0].recovery! : null,
        sd: null,
        uwl: null,
        lwl: null,
        ucl: null,
        lcl: null,
        outOfControlCount: 0,
        warningCount: 0,
        trendRuleCount: 0,
      };
    }

    const baselineCount = Math.min(BASELINE_TARGET_COUNT, validRaw.length);
    const isBaselineShort = validRaw.length < BASELINE_TARGET_COUNT;
    const baselineVals = validRaw.slice(0, baselineCount).map((r) => r.recovery!);

    const cl = baselineVals.reduce((acc, v) => acc + v, 0) / baselineCount;
    const variance =
      baselineVals.reduce((acc, v) => acc + (v - cl) * (v - cl), 0) / (baselineCount - 1);
    const sd = Math.sqrt(variance);

    const uwl = cl + 2 * sd;
    const lwl = cl - 2 * sd;
    const ucl = cl + 3 * sd;
    const lcl = cl - 3 * sd;

    const values = validRaw.map((r) => r.recovery!);

    let outOfControlCount = 0;
    let warningCount = 0;
    let trendRuleCount = 0;

    const validPoints: QcEvaluatedPoint[] = validRaw.map((row, i) => {
      const val = row.recovery!;
      const rules: string[] = [];
      let status: QcPointStatus = 'normal';

      if (sd > 0) {
        // 規則 1：單點超出 ±3SD（失控）
        if (val > ucl || val < lcl) {
          rules.push('超出 ±3SD');
          status = 'out_of_control';
        } else if (val > uwl || val < lwl) {
          // 規則 2：單點超出 ±2SD（警告）
          rules.push('超出 ±2SD');
          status = 'warning';
        }

        // 規則 3：連續 2 點超同側 ±2SD（趨勢失控）
        if (i >= 1) {
          const prev = values[i - 1];
          const bothHigh = prev > uwl && val > uwl;
          const bothLow = prev < lwl && val < lwl;
          if (bothHigh || bothLow) {
            rules.push('連續 2 點超同側 ±2SD');
            status = 'out_of_control';
            trendRuleCount += 1;
          }
        }

        // 規則 4：連續 7 點在平均值同側（偏移趨勢）
        if (i >= 6) {
          const window7 = values.slice(i - 6, i + 1);
          const allAbove = window7.every((v) => v > cl);
          const allBelow = window7.every((v) => v < cl);
          if (allAbove || allBelow) {
            rules.push('連續 7 點在平均值同側');
            if (status === 'normal') status = 'warning';
            trendRuleCount += 1;
          }
        }
      }

      if (status === 'out_of_control') outOfControlCount += 1;
      else if (status === 'warning') warningCount += 1;

      return {
        seq: i + 1,
        rowIndex: row.rowIndex,
        date: row.date,
        qcSample: row.qcSample,
        element: row.element,
        recovery: val,
        phase: i < baselineCount ? 'baseline' : 'monitor',
        zScore: sd > 0 ? (val - cl) / sd : 0,
        status,
        rules,
      };
    });

    return {
      groupKey,
      label,
      qcSample,
      element,
      validPoints,
      invalidRows,
      hasEnoughData: true,
      baselineCount,
      isBaselineShort,
      cl,
      sd,
      uwl,
      lwl,
      ucl,
      lcl,
      outOfControlCount,
      warningCount,
      trendRuleCount,
    };
  });
}

export function formatQcNum(value: number | null, decimals: number): string {
  if (value === null || !Number.isFinite(value)) return '—';
  return value.toFixed(decimals);
}

export function statusLabel(status: QcPointStatus): string {
  if (status === 'out_of_control') return '失控';
  if (status === 'warning') return '警告';
  return '正常';
}

export function buildQcSummaryExportRows(group: QcGroupResult, decimals: number): DataRow[] {
  return [
    {
      品管樣品: group.qcSample,
      分析元素: group.element,
      有效總筆數: group.validPoints.length,
      基準期筆數: group.baselineCount,
      '中心線 CL (%)': group.cl !== null ? Number(group.cl.toFixed(decimals)) : '',
      '標準差 SD (%)': group.sd !== null ? Number(group.sd.toFixed(decimals)) : '',
      '上管制線 UCL (+3SD)': group.ucl !== null ? Number(group.ucl.toFixed(decimals)) : '',
      '上警告線 UWL (+2SD)': group.uwl !== null ? Number(group.uwl.toFixed(decimals)) : '',
      '下警告線 LWL (-2SD)': group.lwl !== null ? Number(group.lwl.toFixed(decimals)) : '',
      '下管制線 LCL (-3SD)': group.lcl !== null ? Number(group.lcl.toFixed(decimals)) : '',
      失控筆數: group.outOfControlCount,
      警告筆數: group.warningCount,
      格式異常筆數: group.invalidRows.length,
    },
  ];
}

export function buildQcDetailExportRows(group: QcGroupResult, decimals: number): DataRow[] {
  const validExport: DataRow[] = group.validPoints.map((p) => ({
    序號: p.seq,
    日期: p.date,
    品管樣品: p.qcSample,
    元素: p.element,
    區段: p.phase === 'baseline' ? '基準期 (前20筆)' : '監控期',
    'Recovery (%)': Number(p.recovery.toFixed(decimals)),
    '與 CL 差距 (SD)': p.zScore !== null ? Number(p.zScore.toFixed(2)) : '',
    判定狀態: statusLabel(p.status),
    觸發規則: p.rules.length > 0 ? p.rules.join('；') : '正常',
  }));

  const invalidExport: DataRow[] = group.invalidRows.map((r) => ({
    序號: '',
    日期: r.date,
    品管樣品: r.qcSample,
    元素: r.element,
    區段: '格式異常',
    'Recovery (%)': r.recoveryRaw,
    '與 CL 差距 (SD)': '',
    判定狀態: '略過',
    觸發規則: r.errorReason ?? '格式異常',
  }));

  return [...validExport, ...invalidExport];
}
