import { useMemo, useState, type ChangeEvent } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { exportToCsv, exportToXlsx, parseSpreadsheetFile, type DataRow } from '../../lib/fileIO';
import { saveToolHistory } from '../../lib/history';
import {
  CALIBRATION_REQUIRED_COLUMNS,
  evaluateSamples,
  evaluateStandards,
  fitLinearCalibration,
  parseCalibrationRows,
  type SampleInputRow,
  type StandardPoint,
} from './logic';

const TOOL_ID = 'icp-ms-calibration';

const INITIAL_STANDARDS: StandardPoint[] = [
  { id: 'std-1', sampleId: 'STD-0', concentration: '0', signal: '120', isSignal: '', enabled: true },
  { id: 'std-2', sampleId: 'STD-1', concentration: '1', signal: '1540', isSignal: '', enabled: true },
  { id: 'std-3', sampleId: 'STD-2', concentration: '5', signal: '7420', isSignal: '', enabled: true },
  { id: 'std-4', sampleId: 'STD-3', concentration: '10', signal: '14850', isSignal: '', enabled: true },
  { id: 'std-5', sampleId: 'STD-4', concentration: '25', signal: '37100', isSignal: '', enabled: true },
];

const INITIAL_SAMPLES: SampleInputRow[] = [
  { id: 'smp-1', sampleId: 'Sample-1', signal: '5200', isSignal: '' },
];

function formatNum(value: number | null, decimals: number): string {
  if (value === null || !Number.isFinite(value)) return '';
  return value.toFixed(decimals);
}

export function IcpMsCalibrationTool() {
  const { isConfigured } = useAuth();
  const [standards, setStandards] = useState<StandardPoint[]>(INITIAL_STANDARDS);
  const [samples, setSamples] = useState<SampleInputRow[]>(INITIAL_SAMPLES);
  const [forceOrigin, setForceOrigin] = useState<boolean>(false);
  const [useInternalStandard, setUseInternalStandard] = useState<boolean>(false);
  const [r2Threshold, setR2Threshold] = useState<number>(0.995);
  const [decimals, setDecimals] = useState<number>(4);
  const [fileName, setFileName] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const regression = useMemo(
    () => fitLinearCalibration(standards, forceOrigin, useInternalStandard),
    [standards, forceOrigin, useInternalStandard]
  );

  const evaluatedStandards = useMemo(
    () => evaluateStandards(standards, regression, useInternalStandard),
    [standards, regression, useInternalStandard]
  );

  const evaluatedSamples = useMemo(
    () => evaluateSamples(samples, regression, useInternalStandard),
    [samples, regression, useInternalStandard]
  );

  async function handleFileUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    setError(null);
    setStatusMessage(null);

    try {
      const parsed = await parseSpreadsheetFile(file, [...CALIBRATION_REQUIRED_COLUMNS]);
      const result = parseCalibrationRows(parsed.rows);
      if (result.standards.length === 0) {
        throw new Error('檔案中找不到樣品類型為 STD（標準品）的資料列。');
      }
      setStandards(result.standards);
      setSamples(result.samples);
      setUseInternalStandard(result.hasInternalStandard);
      setFileName(parsed.fileName);
      setStatusMessage(
        `已讀取 ${parsed.fileName}（標準品 ${result.standards.length} 筆、樣品 ${result.samples.length} 筆）。`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : '檔案處理失敗');
    }
  }

  function updateStandard(id: string, patch: Partial<StandardPoint>) {
    setStandards((prev) => prev.map((pt) => (pt.id === id ? { ...pt, ...patch } : pt)));
  }

  function addStandard() {
    setStandards((prev) => [
      ...prev,
      {
        id: `std-${Date.now()}`,
        sampleId: `STD-${prev.length}`,
        concentration: '',
        signal: '',
        isSignal: '',
        enabled: true,
      },
    ]);
  }

  function removeStandard(id: string) {
    setStandards((prev) => prev.filter((pt) => pt.id !== id));
  }

  function updateSample(id: string, patch: Partial<SampleInputRow>) {
    setSamples((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  }

  function addSample() {
    setSamples((prev) => [
      ...prev,
      {
        id: `smp-${Date.now()}`,
        sampleId: `Sample-${prev.length + 1}`,
        signal: '',
        isSignal: '',
      },
    ]);
  }

  function removeSample(id: string) {
    setSamples((prev) => prev.filter((s) => s.id !== id));
  }

  function buildExportData(): DataRow[] {
    return evaluatedSamples.map((s) => ({
      樣品編號: s.sampleId,
      '訊號 (CPS)': s.signal,
      ...(useInternalStandard ? { '內標訊號 (IS CPS)': s.isSignal } : {}),
      回推濃度: formatNum(s.calculatedConc, decimals),
      '狀態／提醒': s.statusMessage,
    }));
  }

  async function handleSaveHistory() {
    if (!regression.valid) return;
    setError(null);
    try {
      await saveToolHistory(
        TOOL_ID,
        `${fileName || '檢量線計算'} (R²=${regression.rSquared.toFixed(5)})`,
        {
          fileName,
          forceOrigin,
          useInternalStandard,
          slope: regression.slope,
          intercept: regression.intercept,
          rSquared: regression.rSquared,
          samples: buildExportData(),
        }
      );
      setStatusMessage('已儲存至雲端歷史紀錄。');
    } catch (err) {
      setError(err instanceof Error ? err.message : '儲存雲端紀錄失敗');
    }
  }

  const r2Pass = regression.valid && regression.rSquared >= r2Threshold;
  const equationText = regression.valid
    ? forceOrigin
      ? `y = ${regression.slope.toFixed(4)}x`
      : `y = ${regression.slope.toFixed(4)}x ${regression.intercept >= 0 ? '+' : '-'} ${Math.abs(regression.intercept).toFixed(4)}`
    : '尚未完成擬合';

  // SVG 圖表座標換算
  const chartWidth = 520;
  const chartHeight = 250;
  const pad = { top: 20, right: 24, bottom: 36, left: 64 };
  const plotW = chartWidth - pad.left - pad.right;
  const plotH = chartHeight - pad.top - pad.bottom;

  const activeStdPts = evaluatedStandards.filter(
    (p) => p.enabled && p.concNum !== null && p.responseY !== null
  );
  const maxX = Math.max(1, ...activeStdPts.map((p) => p.concNum ?? 0));
  const maxY = Math.max(1, ...activeStdPts.map((p) => p.responseY ?? 0));
  const toSvgX = (x: number) => pad.left + (x / maxX) * plotW;
  const toSvgY = (y: number) => pad.top + plotH - (y / maxY) * plotH;

  return (
    <div className="tool-container">
      <section className="panel">
        <h2>1. 匯入檔案與回歸設定</h2>
        <p className="muted tool-hint">
          支援上傳 Excel / CSV（必要欄位：<code>樣品類型</code>（STD / Sample）、<code>樣品編號</code>、
          <code>訊號 (CPS)</code>；標準品請填 <code>標準品濃度</code>，選填 <code>內標訊號 (IS CPS)</code>），
          或直接使用下方表格手動編輯。
        </p>

        <div className="actions" style={{ marginBottom: '12px' }}>
          <input type="file" accept=".xlsx,.xls,.csv" onChange={handleFileUpload} />
        </div>

        <div className="actions">
          <label className="inline-control checkbox-control">
            <input
              type="checkbox"
              checked={forceOrigin}
              onChange={(e) => setForceOrigin(e.target.checked)}
            />
            <span>強迫過原點（y = ax）</span>
          </label>

          <label className="inline-control checkbox-control">
            <input
              type="checkbox"
              checked={useInternalStandard}
              onChange={(e) => setUseInternalStandard(e.target.checked)}
            />
            <span>啟用內標校正（Analyte / IS）</span>
          </label>

          <label className="inline-control">
            <span>R² 合格門檻</span>
            <input
              type="number"
              step="0.001"
              min="0.9"
              max="1"
              value={r2Threshold}
              onChange={(e) => setR2Threshold(Number(e.target.value) || 0.995)}
              style={{ width: '80px', padding: '5px 6px' }}
            />
          </label>

          <label className="inline-control">
            <span>小數位數</span>
            <select value={decimals} onChange={(e) => setDecimals(Number(e.target.value))}>
              {[2, 3, 4, 5, 6].map((d) => (
                <option key={d} value={d}>
                  {d} 位
                </option>
              ))}
            </select>
          </label>
        </div>

        {error && <p className="message-error">{error}</p>}
        {statusMessage && <p className="message-info">{statusMessage}</p>}
      </section>

      <section className="panel">
        <h2>2. 檢量線擬合與圖表</h2>
        {!regression.valid ? (
          <p className="message-error">{regression.errorMessage}</p>
        ) : (
          <div className="calibration-grid">
            <div className="calibration-stats">
              <div className="stat-row">
                <span className="muted">回歸方程式</span>
                <span className="mono">{equationText}</span>
              </div>
              <div className="stat-row">
                <span className="muted">斜率（Slope）</span>
                <span className="mono">{regression.slope.toFixed(decimals)}</span>
              </div>
              <div className="stat-row">
                <span className="muted">截距（Intercept）</span>
                <span className="mono">{regression.intercept.toFixed(decimals)}</span>
              </div>
              <div className="stat-row">
                <span className="muted">R²</span>
                <span className={`mono ${r2Pass ? 'status-ok' : 'status-error'}`}>
                  {regression.rSquared.toFixed(6)}（{r2Pass ? '合格' : `低於 ${r2Threshold}`}）
                </span>
              </div>
              <div className="stat-row">
                <span className="muted">有效點數 / 範圍</span>
                <span className="mono">
                  {regression.pointCount} 點（{regression.minStandardConc} ～ {regression.maxStandardConc}）
                </span>
              </div>
            </div>

            <div className="chart-wrap">
              <svg viewBox={`0 0 ${chartWidth} ${chartHeight}`} className="calibration-svg">
                {/* 座標軸 */}
                <line
                  x1={pad.left}
                  y1={pad.top}
                  x2={pad.left}
                  y2={pad.top + plotH}
                  stroke="#9ca3af"
                  strokeWidth="1"
                />
                <line
                  x1={pad.left}
                  y1={pad.top + plotH}
                  x2={pad.left + plotW}
                  y2={pad.top + plotH}
                  stroke="#9ca3af"
                  strokeWidth="1"
                />
                {/* 回歸線 */}
                <line
                  x1={toSvgX(0)}
                  y1={toSvgY(regression.intercept)}
                  x2={toSvgX(maxX)}
                  y2={toSvgY(regression.slope * maxX + regression.intercept)}
                  stroke="#1d4ed8"
                  strokeWidth="2"
                />
                {/* 標準品散佈點 */}
                {activeStdPts.map((pt) => (
                  <circle
                    key={pt.id}
                    cx={toSvgX(pt.concNum ?? 0)}
                    cy={toSvgY(pt.responseY ?? 0)}
                    r="4"
                    fill="#111827"
                  />
                ))}
                {/* 軸標籤 */}
                <text x={pad.left + plotW / 2} y={chartHeight - 6} textAnchor="middle" fontSize="11" fill="#4b5563">
                  標準品濃度
                </text>
                <text x={pad.left} y={chartHeight - 16} textAnchor="middle" fontSize="10" fill="#6b7280">
                  0
                </text>
                <text x={pad.left + plotW} y={chartHeight - 16} textAnchor="end" fontSize="10" fill="#6b7280">
                  {maxX}
                </text>
                <text x={pad.left - 6} y={pad.top + 8} textAnchor="end" fontSize="10" fill="#6b7280">
                  {maxY.toExponential(1)}
                </text>
              </svg>
            </div>
          </div>
        )}
      </section>

      <section className="panel">
        <div className="panel-header">
          <h2>3. 標準品檢核表（STD）</h2>
          <button type="button" onClick={addStandard}>
            + 新增標準點
          </button>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>啟用</th>
                <th>樣品編號</th>
                <th className="num">標準品濃度</th>
                <th className="num">訊號 (CPS)</th>
                {useInternalStandard && <th className="num">內標訊號 (IS CPS)</th>}
                <th className="num">回推濃度</th>
                <th className="num">%RE</th>
                <th>狀態</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {evaluatedStandards.map((pt) => (
                <tr key={pt.id} className={!pt.enabled ? 'row-muted' : ''}>
                  <td>
                    <input
                      type="checkbox"
                      checked={pt.enabled}
                      onChange={(e) => updateStandard(pt.id, { enabled: e.target.checked })}
                    />
                  </td>
                  <td>
                    <input
                      className="cell-input mono"
                      value={pt.sampleId}
                      onChange={(e) => updateStandard(pt.id, { sampleId: e.target.value })}
                    />
                  </td>
                  <td className="num">
                    <input
                      className="cell-input mono num"
                      value={pt.concentration}
                      onChange={(e) => updateStandard(pt.id, { concentration: e.target.value })}
                    />
                  </td>
                  <td className="num">
                    <input
                      className="cell-input mono num"
                      value={pt.signal}
                      onChange={(e) => updateStandard(pt.id, { signal: e.target.value })}
                    />
                  </td>
                  {useInternalStandard && (
                    <td className="num">
                      <input
                        className="cell-input mono num"
                        value={pt.isSignal}
                        onChange={(e) => updateStandard(pt.id, { isSignal: e.target.value })}
                      />
                    </td>
                  )}
                  <td className="mono num">{formatNum(pt.backCalcConc, decimals)}</td>
                  <td className="mono num">
                    {pt.relativeErrorPct !== null ? `${pt.relativeErrorPct.toFixed(2)}%` : '—'}
                  </td>
                  <td className="muted">{pt.statusMessage}</td>
                  <td>
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => removeStandard(pt.id)}
                    >
                      刪除
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel">
        <div className="panel-header">
          <h2>4. 待測樣品回推結果（Sample）</h2>
          <div className="actions">
            <button type="button" onClick={addSample}>
              + 新增樣品
            </button>
            <button
              type="button"
              disabled={evaluatedSamples.length === 0}
              onClick={() => exportToXlsx(buildExportData(), 'ICP-MS檢量線計算結果.xlsx')}
            >
              匯出 Excel
            </button>
            <button
              type="button"
              disabled={evaluatedSamples.length === 0}
              onClick={() => exportToCsv(buildExportData(), 'ICP-MS檢量線計算結果.csv')}
            >
              匯出 CSV
            </button>
            <button
              type="button"
              disabled={!isConfigured || !regression.valid}
              title={isConfigured ? '儲存至雲端歷史紀錄' : '尚未設定 Supabase 連線，無法儲存雲端紀錄'}
              onClick={() => void handleSaveHistory()}
            >
              儲存雲端紀錄
            </button>
          </div>
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>樣品編號</th>
                <th className="num">訊號 (CPS)</th>
                {useInternalStandard && <th className="num">內標訊號 (IS CPS)</th>}
                <th className="num">回推濃度</th>
                <th>狀態／提醒</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {evaluatedSamples.map((s) => (
                <tr key={s.id} className={s.isError ? 'row-error' : s.isWarning ? 'row-warning' : ''}>
                  <td>
                    <input
                      className="cell-input mono"
                      value={s.sampleId}
                      onChange={(e) => updateSample(s.id, { sampleId: e.target.value })}
                    />
                  </td>
                  <td className="num">
                    <input
                      className="cell-input mono num"
                      value={s.signal}
                      onChange={(e) => updateSample(s.id, { signal: e.target.value })}
                    />
                  </td>
                  {useInternalStandard && (
                    <td className="num">
                      <input
                        className="cell-input mono num"
                        value={s.isSignal}
                        onChange={(e) => updateSample(s.id, { isSignal: e.target.value })}
                      />
                    </td>
                  )}
                  <td className="mono num">{formatNum(s.calculatedConc, decimals)}</td>
                  <td className={s.isError ? 'status-error' : s.isWarning ? 'status-warning' : 'status-ok'}>
                    {s.statusMessage}
                  </td>
                  <td>
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => removeSample(s.id)}
                    >
                      刪除
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
