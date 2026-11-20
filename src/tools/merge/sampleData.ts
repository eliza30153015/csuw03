import Papa from 'papaparse';
import type { DataRow } from '../../lib/fileIO';
import type { BatchDataset } from './logic';
import batch20260920Raw from '../../../doc/batch_20260920.csv?raw';
import batch20260927Raw from '../../../doc/batch_20260927.csv?raw';
import batch20261004Raw from '../../../doc/batch_20261004.csv?raw';

function parseRawCsv(fileName: string, rawText: string): BatchDataset {
  const parsed = Papa.parse<DataRow>(rawText, {
    header: true,
    skipEmptyLines: true,
    dynamicTyping: true,
  });

  return {
    fileName,
    headers: parsed.meta.fields ?? [],
    rows: parsed.data,
  };
}

/**
 * 載入 doc/ 內建的三週示範批次資料
 */
export function loadSampleBatches(): BatchDataset[] {
  return [
    parseRawCsv('batch_20260920.csv', batch20260920Raw),
    parseRawCsv('batch_20260927.csv', batch20260927Raw),
    parseRawCsv('batch_20261004.csv', batch20261004Raw),
  ];
}
