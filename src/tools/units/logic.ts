import type { DataRow } from '../../lib/fileIO';

export const REQUIRED_COLUMNS = [
  '樣品編號',
  '樣品類型',
  '元素',
  '上機濃度',
  '單位',
  '稀釋倍數',
  '定容體積 (mL)',
  '樣品重 (g)',
] as const;

export type SampleType = '水樣' | '土壤' | '食品';

export interface UnitConversionRow {
  rowNumber: number;
  sampleId: string;
  sampleType: string;
  element: string;
  rawConcentration: string;
  unit: string;
  dilutionFactor: string;
  finalVolumeMl: string;
  sampleWeightG: string;
  reportValue: number | null;
  reportUnit: string;
  isError: boolean;
  statusMessage: string;
}

const UNIT_TO_UG_PER_L: Record<string, number> = {
  'ng/l': 0.001,
  ppt: 0.001,
  'ug/l': 1,
  ppb: 1,
  'ng/ml': 1,
  'mg/l': 1000,
  ppm: 1000,
  'ug/ml': 1000,
  'g/l': 1_000_000,
  'mg/ml': 1_000_000,
  '%': 10_000_000,
};

function cleanText(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value).trim();
}

function normalizeUnit(rawUnit: string): string {
  return rawUnit
    .trim()
    .toLowerCase()
    .replace(/[\u00b5\u03bc]/g, 'u')
    .replace(/\s+/g, '');
}

function parseNumeric(value: unknown): { missing: boolean; num: number } {
  if (value === null || value === undefined) {
    return { missing: true, num: NaN };
  }
  if (typeof value === 'number') {
    return { missing: false, num: Number.isFinite(value) ? value : NaN };
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed === '') {
      return { missing: true, num: NaN };
    }
    const num = Number(trimmed);
    return { missing: false, num: Number.isFinite(num) ? num : NaN };
  }
  return { missing: false, num: NaN };
}

function isValidSampleType(value: string): value is SampleType {
  return value === '水樣' || value === '土壤' || value === '食品';
}

export function formatReportValue(value: number | null, decimals: number): string {
  if (value === null || !Number.isFinite(value)) return '';
  return value.toFixed(decimals);
}

/**
 * 將上傳的表格列進行清理、單位正規化與報告濃度換算
 */
export function convertUnitRows(rows: DataRow[]): UnitConversionRow[] {
  return rows.map((row, index) => {
    const rowNumber = index + 2;
    const sampleId = cleanText(row['樣品編號']);
    const sampleType = cleanText(row['樣品類型']);
    const element = cleanText(row['元素']);
    const rawConcentration = cleanText(row['上機濃度']);
    const unit = cleanText(row['單位']);
    const dilutionFactorText = cleanText(row['稀釋倍數']);
    const finalVolumeText = cleanText(row['定容體積 (mL)']);
    const sampleWeightText = cleanText(row['樣品重 (g)']);

    const errors: string[] = [];

    if (!isValidSampleType(sampleType)) {
      errors.push('樣品類型無法辨識（須為水樣、土壤或食品）');
    }

    const concParsed = parseNumeric(row['上機濃度']);
    if (concParsed.missing) {
      errors.push('上機濃度缺值');
    } else if (Number.isNaN(concParsed.num)) {
      errors.push('上機濃度非數值');
    } else if (concParsed.num < 0) {
      errors.push('上機濃度為負值');
    }

    const normalizedUnit = normalizeUnit(unit);
    const unitFactor = UNIT_TO_UG_PER_L[normalizedUnit];
    if (unit === '') {
      errors.push('單位缺值');
    } else if (unitFactor === undefined) {
      errors.push(`無法辨識單位「${unit}」`);
    }

    const dilutionParsed = parseNumeric(row['稀釋倍數']);
    if (dilutionParsed.missing) {
      errors.push('稀釋倍數缺值');
    } else if (Number.isNaN(dilutionParsed.num)) {
      errors.push('稀釋倍數非數值');
    } else if (dilutionParsed.num <= 0) {
      errors.push('稀釋倍數須大於 0');
    }

    const volumeParsed = parseNumeric(row['定容體積 (mL)']);
    const weightParsed = parseNumeric(row['樣品重 (g)']);

    if (sampleType === '土壤' || sampleType === '食品') {
      if (volumeParsed.missing) {
        errors.push('缺少定容體積 (mL)');
      } else if (Number.isNaN(volumeParsed.num)) {
        errors.push('定容體積非數值');
      } else if (volumeParsed.num <= 0) {
        errors.push('定容體積須大於 0');
      }

      if (weightParsed.missing) {
        errors.push('缺少樣品重 (g)');
      } else if (Number.isNaN(weightParsed.num)) {
        errors.push('樣品重非數值');
      } else if (weightParsed.num <= 0) {
        errors.push('樣品重須大於 0');
      }
    }

    const expectedReportUnit =
      sampleType === '水樣' ? 'µg/L' : sampleType === '土壤' || sampleType === '食品' ? 'mg/kg' : '';

    if (errors.length > 0) {
      return {
        rowNumber,
        sampleId,
        sampleType,
        element,
        rawConcentration,
        unit,
        dilutionFactor: dilutionFactorText,
        finalVolumeMl: finalVolumeText,
        sampleWeightG: sampleWeightText,
        reportValue: null,
        reportUnit: expectedReportUnit,
        isError: true,
        statusMessage: errors.join('；'),
      };
    }

    const concInUgPerL = concParsed.num * unitFactor;
    const reportValue =
      sampleType === '水樣'
        ? concInUgPerL * dilutionParsed.num
        : (concInUgPerL * dilutionParsed.num * volumeParsed.num) / (weightParsed.num * 1000);

    return {
      rowNumber,
      sampleId,
      sampleType,
      element,
      rawConcentration,
      unit,
      dilutionFactor: dilutionFactorText,
      finalVolumeMl: finalVolumeText,
      sampleWeightG: sampleWeightText,
      reportValue,
      reportUnit: expectedReportUnit,
      isError: false,
      statusMessage: '正常',
    };
  });
}

export function buildExportRows(rows: UnitConversionRow[], decimals: number): DataRow[] {
  return rows.map((row) => ({
    樣品編號: row.sampleId,
    樣品類型: row.sampleType,
    元素: row.element,
    上機濃度: row.rawConcentration,
    單位: row.unit,
    稀釋倍數: row.dilutionFactor,
    '定容體積 (mL)': row.finalVolumeMl,
    '樣品重 (g)': row.sampleWeightG,
    報告濃度: formatReportValue(row.reportValue, decimals),
    報告單位: row.reportUnit,
    '狀態／異常說明': row.statusMessage,
  }));
}
