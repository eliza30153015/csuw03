import type { DataRow } from '../../lib/fileIO';

export const SAMPLE_QC_HEADERS = ['Date', 'QC Sample', 'Element', 'Recovery (%)'];

/**
 * 內建 40 天品管回收率範例資料（對齊 doc/lcs_pb_recovery.csv）
 */
const SAMPLE_QC_TUPLES: Array<[string, string, string, number]> = [
  ['2026-08-01', 'LCS', 'Pb', 99.7],
  ['2026-08-02', 'LCS', 'Pb', 100],
  ['2026-08-03', 'LCS', 'Pb', 101.6],
  ['2026-08-04', 'LCS', 'Pb', 97],
  ['2026-08-05', 'LCS', 'Pb', 100.3],
  ['2026-08-06', 'LCS', 'Pb', 98.4],
  ['2026-08-07', 'LCS', 'Pb', 100],
  ['2026-08-08', 'LCS', 'Pb', 100.3],
  ['2026-08-09', 'LCS', 'Pb', 102.2],
  ['2026-08-10', 'LCS', 'Pb', 97],
  ['2026-08-11', 'LCS', 'Pb', 101.6],
  ['2026-08-12', 'LCS', 'Pb', 102.1],
  ['2026-08-13', 'LCS', 'Pb', 98.2],
  ['2026-08-14', 'LCS', 'Pb', 96.1],
  ['2026-08-15', 'LCS', 'Pb', 97.9],
  ['2026-08-16', 'LCS', 'Pb', 99.5],
  ['2026-08-17', 'LCS', 'Pb', 102.3],
  ['2026-08-18', 'LCS', 'Pb', 103],
  ['2026-08-19', 'LCS', 'Pb', 95.2],
  ['2026-08-20', 'LCS', 'Pb', 96.3],
  ['2026-08-21', 'LCS', 'Pb', 104.7],
  ['2026-08-22', 'LCS', 'Pb', 99.5],
  ['2026-08-23', 'LCS', 'Pb', 98.4],
  ['2026-08-24', 'LCS', 'Pb', 104.6],
  ['2026-08-25', 'LCS', 'Pb', 101.1],
  ['2026-08-26', 'LCS', 'Pb', 101.3],
  ['2026-08-27', 'LCS', 'Pb', 98.9],
  ['2026-08-28', 'LCS', 'Pb', 109.4],
  ['2026-08-29', 'LCS', 'Pb', 94],
  ['2026-08-30', 'LCS', 'Pb', 104.7],
  ['2026-08-31', 'LCS', 'Pb', 100.6],
  ['2026-09-01', 'LCS', 'Pb', 100.6],
  ['2026-09-02', 'LCS', 'Pb', 103.8],
  ['2026-09-03', 'LCS', 'Pb', 105.9],
  ['2026-09-04', 'LCS', 'Pb', 105.9],
  ['2026-09-05', 'LCS', 'Pb', 100.9],
  ['2026-09-06', 'LCS', 'Pb', 99.5],
  ['2026-09-07', 'LCS', 'Pb', 90.5],
  ['2026-09-08', 'LCS', 'Pb', 94.3],
  ['2026-09-09', 'LCS', 'Pb', 101],
];

export function loadSampleQcDataset(): {
  fileName: string;
  headers: string[];
  rows: DataRow[];
} {
  const rows: DataRow[] = SAMPLE_QC_TUPLES.map(([date, qcSample, element, recovery]) => ({
    Date: date,
    'QC Sample': qcSample,
    Element: element,
    'Recovery (%)': recovery,
  }));

  return {
    fileName: 'lcs_pb_recovery.csv（內建範例）',
    headers: SAMPLE_QC_HEADERS,
    rows,
  };
}
