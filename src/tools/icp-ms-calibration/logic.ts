import type { DataRow } from '../../lib/fileIO';

export const CALIBRATION_REQUIRED_COLUMNS = [
  '樣品類型',
  '樣品編號',
  '訊號 (CPS)',
] as const;

export interface StandardPoint {
  id: string;
  sampleId: string;
  concentration: string;
  signal: string;
  isSignal: string;
  enabled: boolean;
}

export interface SampleInputRow {
  id: string;
  sampleId: string;
  signal: string;
  isSignal: string;
}

export interface RegressionResult {
  valid: boolean;
  errorMessage?: string;
  slope: number;
  intercept: number;
  rSquared: number;
  pointCount: number;
  maxStandardConc: number;
  minStandardConc: number;
}

export interface EvaluatedStandardPoint extends StandardPoint {
  concNum: number | null;
  responseY: number | null;
  backCalcConc: number | null;
  relativeErrorPct: number | null;
  statusMessage: string;
}

export interface EvaluatedSampleRow extends SampleInputRow {
  responseY: number | null;
  calculatedConc: number | null;
  isError: boolean;
  isWarning: boolean;
  statusMessage: string;
}

function cleanText(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value).trim();
}

function parseFiniteNumber(raw: string): number | null {
  const trimmed = raw.trim();
  if (trimmed === '') return null;
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : NaN;
}

/**
 * 解析上傳的 Excel / CSV 檔案為標準品列表與樣品列表
 */
export function parseCalibrationRows(rows: DataRow[]): {
  standards: StandardPoint[];
  samples: SampleInputRow[];
  hasInternalStandard: boolean;
} {
  const standards: StandardPoint[] = [];
  const samples: SampleInputRow[] = [];
  let hasInternalStandard = false;

  rows.forEach((row, idx) => {
    const rawType = cleanText(row['樣品類型']).toUpperCase();
    const sampleId = cleanText(row['樣品編號']) || `Row-${idx + 1}`;
    const concentration = cleanText(row['標準品濃度']);
    const signal = cleanText(row['訊號 (CPS)']);
    const isSignal = cleanText(row['內標訊號 (IS CPS)']);

    if (isSignal !== '') {
      hasInternalStandard = true;
    }

    if (rawType === 'STD' || rawType === 'STANDARD' || rawType === '標準品') {
      standards.push({
        id: `std-${idx}-${Date.now()}`,
        sampleId,
        concentration,
        signal,
        isSignal,
        enabled: true,
      });
    } else {
      samples.push({
        id: `smp-${idx}-${Date.now()}`,
        sampleId,
        signal,
        isSignal,
      });
    }
  });

  return { standards, samples, hasInternalStandard };
}

/**
 * 計算線性回歸（一般 y = ax + b 或強迫過原點 y = ax）
 */
export function fitLinearCalibration(
  standards: StandardPoint[],
  forceOrigin: boolean,
  useInternalStandard: boolean
): RegressionResult {
  const activePoints: { x: number; y: number }[] = [];

  for (const pt of standards) {
    if (!pt.enabled) continue;
    const x = parseFiniteNumber(pt.concentration);
    const sig = parseFiniteNumber(pt.signal);
    if (x === null || Number.isNaN(x) || sig === null || Number.isNaN(sig)) continue;

    if (useInternalStandard) {
      const isSig = parseFiniteNumber(pt.isSignal);
      if (isSig === null || Number.isNaN(isSig) || isSig <= 0) continue;
      activePoints.push({ x, y: sig / isSig });
    } else {
      activePoints.push({ x, y: sig });
    }
  }

  if (activePoints.length < 2) {
    return {
      valid: false,
      errorMessage: '有效標準品點位不足 2 點，無法計算檢量線。',
      slope: 0,
      intercept: 0,
      rSquared: 0,
      pointCount: activePoints.length,
      maxStandardConc: 0,
      minStandardConc: 0,
    };
  }

  const n = activePoints.length;
  const xs = activePoints.map((p) => p.x);
  const ys = activePoints.map((p) => p.y);
  const maxStandardConc = Math.max(...xs);
  const minStandardConc = Math.min(...xs);

  const meanX = xs.reduce((acc, v) => acc + v, 0) / n;
  const meanY = ys.reduce((acc, v) => acc + v, 0) / n;
  const syy = ys.reduce((acc, y) => acc + (y - meanY) ** 2, 0);

  if (forceOrigin) {
    const sumXX = xs.reduce((acc, x) => acc + x * x, 0);
    if (sumXX === 0) {
      return {
        valid: false,
        errorMessage: '標準品濃度皆為 0，無法進行過原點回歸。',
        slope: 0,
        intercept: 0,
        rSquared: 0,
        pointCount: n,
        maxStandardConc,
        minStandardConc,
      };
    }
    const sumXY = activePoints.reduce((acc, p) => acc + p.x * p.y, 0);
    const slope = sumXY / sumXX;
    const ssRes = activePoints.reduce((acc, p) => acc + (p.y - slope * p.x) ** 2, 0);
    const rSquared = syy > 0 ? Math.max(0, 1 - ssRes / syy) : 1;

    return {
      valid: true,
      slope,
      intercept: 0,
      rSquared,
      pointCount: n,
      maxStandardConc,
      minStandardConc,
    };
  }

  const sxx = xs.reduce((acc, x) => acc + (x - meanX) ** 2, 0);
  if (sxx === 0) {
    return {
      valid: false,
      errorMessage: '標準品濃度全部相同，無法擬合檢量線。',
      slope: 0,
      intercept: 0,
      rSquared: 0,
      pointCount: n,
      maxStandardConc,
      minStandardConc,
    };
  }

  const sxy = activePoints.reduce((acc, p) => acc + (p.x - meanX) * (p.y - meanY), 0);
  const slope = sxy / sxx;
  const intercept = meanY - slope * meanX;
  const rSquared = syy > 0 ? (sxy * sxy) / (sxx * syy) : 1;

  return {
    valid: true,
    slope,
    intercept,
    rSquared,
    pointCount: n,
    maxStandardConc,
    minStandardConc,
  };
}

/**
 * 評估各標準品回推濃度與 %RE
 */
export function evaluateStandards(
  standards: StandardPoint[],
  regression: RegressionResult,
  useInternalStandard: boolean
): EvaluatedStandardPoint[] {
  return standards.map((pt) => {
    const concNum = parseFiniteNumber(pt.concentration);
    const sig = parseFiniteNumber(pt.signal);
    const isSig = useInternalStandard ? parseFiniteNumber(pt.isSignal) : null;

    let responseY: number | null = null;
    const errors: string[] = [];

    if (concNum === null) errors.push('缺少濃度');
    else if (Number.isNaN(concNum)) errors.push('濃度非數值');

    if (sig === null) errors.push('缺少訊號');
    else if (Number.isNaN(sig)) errors.push('訊號非數值');

    if (useInternalStandard) {
      if (isSig === null) errors.push('缺少內標訊號');
      else if (Number.isNaN(isSig) || isSig <= 0) errors.push('內標訊號無效');
    }

    if (errors.length === 0 && sig !== null) {
      responseY = useInternalStandard && isSig ? sig / isSig : sig;
    }

    if (!pt.enabled) {
      return {
        ...pt,
        concNum: concNum !== null && !Number.isNaN(concNum) ? concNum : null,
        responseY,
        backCalcConc: null,
        relativeErrorPct: null,
        statusMessage: '已停用',
      };
    }

    if (errors.length > 0 || !regression.valid || regression.slope === 0 || responseY === null) {
      return {
        ...pt,
        concNum: concNum !== null && !Number.isNaN(concNum) ? concNum : null,
        responseY,
        backCalcConc: null,
        relativeErrorPct: null,
        statusMessage: errors.length > 0 ? errors.join('；') : '無法計算',
      };
    }

    const backCalcConc = (responseY - regression.intercept) / regression.slope;
    const relativeErrorPct =
      concNum !== null && concNum > 0 ? ((backCalcConc - concNum) / concNum) * 100 : null;

    return {
      ...pt,
      concNum,
      responseY,
      backCalcConc,
      relativeErrorPct,
      statusMessage: '納入擬合',
    };
  });
}

/**
 * 計算待測樣品回推濃度與異常提醒
 */
export function evaluateSamples(
  samples: SampleInputRow[],
  regression: RegressionResult,
  useInternalStandard: boolean
): EvaluatedSampleRow[] {
  return samples.map((sample) => {
    const sig = parseFiniteNumber(sample.signal);
    const isSig = useInternalStandard ? parseFiniteNumber(sample.isSignal) : null;
    const errors: string[] = [];

    if (sig === null) errors.push('缺少訊號');
    else if (Number.isNaN(sig)) errors.push('訊號非數值');

    if (useInternalStandard) {
      if (isSig === null) errors.push('缺少內標訊號');
      else if (Number.isNaN(isSig) || isSig <= 0) errors.push('內標訊號須大於 0');
    }

    if (errors.length > 0) {
      return {
        ...sample,
        responseY: null,
        calculatedConc: null,
        isError: true,
        isWarning: false,
        statusMessage: errors.join('；'),
      };
    }

    if (!regression.valid || regression.slope === 0) {
      return {
        ...sample,
        responseY: null,
        calculatedConc: null,
        isError: true,
        isWarning: false,
        statusMessage: '檢量線尚未就緒',
      };
    }

    const responseY = useInternalStandard && isSig ? (sig as number) / isSig : (sig as number);
    const calculatedConc = (responseY - regression.intercept) / regression.slope;

    if (calculatedConc < 0) {
      return {
        ...sample,
        responseY,
        calculatedConc,
        isError: false,
        isWarning: true,
        statusMessage: '低於 0 (< 0)',
      };
    }

    if (calculatedConc > regression.maxStandardConc) {
      return {
        ...sample,
        responseY,
        calculatedConc,
        isError: false,
        isWarning: true,
        statusMessage: '超出檢量線上限',
      };
    }

    return {
      ...sample,
      responseY,
      calculatedConc,
      isError: false,
      isWarning: false,
      statusMessage: '正常',
    };
  });
}
