import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import {
  exportMultiSheetXlsx,
  exportToCsv,
  parseSpreadsheetFile,
} from '../../lib/fileIO';
import {
  deleteToolHistory,
  fetchToolHistory,
  saveToolHistory,
  type ToolHistoryRecord,
} from '../../lib/history';
import {
  buildQcDetailExportRows,
  buildQcSummaryExportRows,
  evaluateQcGroups,
  formatQcNum,
  parseQcDataset,
  statusLabel,
  type QcDataset,
  type QcEvaluatedPoint,
  type QcGroupResult,
} from './logic';
import { loadSampleQcDataset } from './sampleData';

const TOOL_ID = 'qc';

interface QcHistoryPayload extends Record<string, unknown> {
  fileName: string;
  groupLabel: string;
  validCount: number;
  baselineCount: number;
  cl: number | null;
  sd: number | null;
  outOfControlCount: number;
  warningCount: number;
}

function getPointColor(status: QcEvaluatedPoint['status']): string {
  if (status === 'out_of_control') return '#dc2626';
  if (status === 'warning') return '#d97706';
  return '#1d4ed8';
}

export function QcTool() {
  const { isConfigured } = useAuth();
  const svgRef = useRef<SVGSVGElement | null>(null);

  const [dataset, setDataset] = useState<QcDataset | null>(null);
  const [selectedGroupKey, setSelectedGroupKey] = useState<string>('');
  const [decimals, setDecimals] = useState<number>(2);
  const [tableFilter, setTableFilter] = useState<'all' | 'abnormal'>('all');
  const [hoveredSeq, setHoveredSeq] = useState<number | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const [historyList, setHistoryList] = useState<ToolHistoryRecord<QcHistoryPayload>[]>([]);
  const [historyLoading, setHistoryLoading] = useState<boolean>(false);

  useEffect(() => {
    if (!isConfigured) return;
    let cancelled = false;
    setHistoryLoading(true);
    fetchToolHistory<QcHistoryPayload>(TOOL_ID)
      .then((records) => {
        if (!cancelled) setHistoryList(records);
      })
      .catch(() => {
        // 尚未登入或無權限時靜默處理
      })
      .finally(() => {
        if (!cancelled) setHistoryLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isConfigured]);

  const groups: QcGroupResult[] = useMemo(() => {
    if (!dataset) return [];
    return evaluateQcGroups(dataset);
  }, [dataset]);

  const activeGroup: QcGroupResult | null = useMemo(() => {
    if (groups.length === 0) return null;
    return groups.find((g) => g.groupKey === selectedGroupKey) ?? groups[0];
  }, [groups, selectedGroupKey]);

  async function handleFileUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    setError(null);
    setStatusMessage(null);
    setHoveredSeq(null);

    try {
      const parsed = await parseSpreadsheetFile(file);
      const nextDataset = parseQcDataset(parsed.fileName, parsed.headers, parsed.rows);
      setDataset(nextDataset);
      setSelectedGroupKey('');
      setStatusMessage(`已匯入品管檔：${parsed.fileName}（共 ${nextDataset.rows.length} 筆資料）。`);
    } catch (err) {
      setError(err instanceof Error ? err.message : '品管檔案讀取失敗');
    } finally {
      event.target.value = '';
    }
  }

  function handleLoadSample() {
    setError(null);
    setHoveredSeq(null);
    const sample = loadSampleQcDataset();
    const parsed = parseQcDataset(sample.fileName, sample.headers, sample.rows);
    setDataset(parsed);
    setSelectedGroupKey('');
    setStatusMessage('已載入內建範例資料（40 天 LCS / Pb 回收率紀錄）。');
  }

  function handleClear() {
    setDataset(null);
    setSelectedGroupKey('');
    setHoveredSeq(null);
    setError(null);
    setStatusMessage(null);
  }

  function getSafeExportPrefix(group: QcGroupResult): string {
    const raw = `qc_${group.qcSample}_${group.element}`;
    return raw.replace(/[^a-zA-Z0-9_\-\u4e00-\u9fff]+/g, '_');
  }

  function handleExportSvg() {
    if (!svgRef.current || !activeGroup) return;
    const serializer = new XMLSerializer();
    let source = serializer.serializeToString(svgRef.current);
    if (!source.includes('xmlns="http://www.w3.org/2000/svg"')) {
      source = source.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
    }
    const blob = new Blob([source], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${getSafeExportPrefix(activeGroup)}_chart.svg`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  function handleExportPng() {
    if (!svgRef.current || !activeGroup) return;
    const svgEl = svgRef.current;
    const serializer = new XMLSerializer();
    let source = serializer.serializeToString(svgEl);
    if (!source.includes('xmlns="http://www.w3.org/2000/svg"')) {
      source = source.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
    }

    const svgBlob = new Blob([source], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    const img = new Image();
    const width = 920;
    const height = 400;
    const scale = 2;

    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = width * scale;
      canvas.height = height * scale;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.scale(scale, scale);
        ctx.drawImage(img, 0, 0, width, height);
        const pngUrl = canvas.toDataURL('image/png');
        const link = document.createElement('a');
        link.href = pngUrl;
        link.download = `${getSafeExportPrefix(activeGroup)}_chart.png`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      }
      URL.revokeObjectURL(url);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      setError('PNG 圖檔轉換失敗，請改用 SVG 匯出。');
    };
    img.src = url;
  }

  function handleExportXlsx() {
    if (!activeGroup) return;
    exportMultiSheetXlsx(
      [
        { name: '統計摘要', rows: buildQcSummaryExportRows(activeGroup, decimals) },
        { name: '品管明細', rows: buildQcDetailExportRows(activeGroup, decimals) },
      ],
      `${getSafeExportPrefix(activeGroup)}_report.xlsx`
    );
  }

  function handleExportCsv() {
    if (!activeGroup) return;
    exportToCsv(
      buildQcDetailExportRows(activeGroup, decimals),
      `${getSafeExportPrefix(activeGroup)}_detail.csv`
    );
  }

  async function handleSaveHistory() {
    if (!activeGroup || !dataset) return;
    setError(null);
    try {
      const record = await saveToolHistory<QcHistoryPayload>(
        TOOL_ID,
        `QC 管制圖（${activeGroup.label}，共 ${activeGroup.validPoints.length} 筆，失控 ${activeGroup.outOfControlCount} 筆）`,
        {
          fileName: dataset.fileName,
          groupLabel: activeGroup.label,
          validCount: activeGroup.validPoints.length,
          baselineCount: activeGroup.baselineCount,
          cl: activeGroup.cl,
          sd: activeGroup.sd,
          outOfControlCount: activeGroup.outOfControlCount,
          warningCount: activeGroup.warningCount,
        }
      );
      setHistoryList((prev) => [record, ...prev]);
      setStatusMessage('已儲存至雲端歷史紀錄。');
    } catch (err) {
      setError(err instanceof Error ? err.message : '儲存雲端紀錄失敗');
    }
  }

  async function handleDeleteHistory(id: string) {
    setError(null);
    try {
      await deleteToolHistory(id);
      setHistoryList((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : '刪除雲端紀錄失敗');
    }
  }

  // 計算 SVG 管制圖座標
  const chartData = useMemo(() => {
    if (!activeGroup || !activeGroup.hasEnoughData || activeGroup.cl === null) {
      return null;
    }

    const width = 920;
    const height = 400;
    const padLeft = 64;
    const padRight = 138;
    const padTop = 44;
    const padBottom = 64;
    const plotW = width - padLeft - padRight;
    const plotH = height - padTop - padBottom;

    const points = activeGroup.validPoints;
    const allYValues = [
      ...points.map((p) => p.recovery),
      activeGroup.ucl!,
      activeGroup.lcl!,
    ];
    const rawMin = Math.min(...allYValues);
    const rawMax = Math.max(...allYValues);
    const ySpan = Math.max(rawMax - rawMin, 2);
    const yMin = rawMin - ySpan * 0.12;
    const yMax = rawMax + ySpan * 0.12;

    const xForIndex = (idx: number) => {
      if (points.length <= 1) return padLeft + plotW / 2;
      return padLeft + (idx / (points.length - 1)) * plotW;
    };
    const yForValue = (v: number) =>
      padTop + ((yMax - v) / (yMax - yMin)) * plotH;

    // 產生 5 條 Y 軸刻度
    const yTicks: number[] = [];
    for (let i = 0; i <= 4; i++) {
      yTicks.push(yMin + ((yMax - yMin) * i) / 4);
    }

    // 計算基準區右邊界 X（位於第 baselineCount 與第 baselineCount+1 點中間）
    const hasMonitorPhase = points.length > activeGroup.baselineCount;
    const dividerX = hasMonitorPhase
      ? (xForIndex(activeGroup.baselineCount - 1) + xForIndex(activeGroup.baselineCount)) / 2
      : padLeft + plotW;

    const coords = points.map((p, idx) => ({
      point: p,
      x: xForIndex(idx),
      y: yForValue(p.recovery),
    }));

    const polylinePoints = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');

    // X 軸標籤最多顯示約 8 個避免重疊
    const maxLabels = 8;
    const step = Math.max(1, Math.ceil(points.length / maxLabels));
    const xTicks = coords.filter((_, idx) => idx % step === 0 || idx === points.length - 1);

    return {
      width,
      height,
      padLeft,
      padRight,
      padTop,
      padBottom,
      plotW,
      plotH,
      yTicks,
      xTicks,
      coords,
      polylinePoints,
      hasMonitorPhase,
      dividerX,
      yForValue,
    };
  }, [activeGroup]);

  const hoveredCoord = useMemo(() => {
    if (!chartData || hoveredSeq === null) return null;
    return chartData.coords.find((c) => c.point.seq === hoveredSeq) ?? null;
  }, [chartData, hoveredSeq]);

  const filteredTablePoints = useMemo(() => {
    if (!activeGroup) return [];
    if (tableFilter === 'abnormal') {
      return activeGroup.validPoints.filter((p) => p.status !== 'normal');
    }
    return activeGroup.validPoints;
  }, [activeGroup, tableFilter]);

  return (
    <div className="tool-container">
      {/* 1. 檔案上傳與分組設定 */}
      <section className="panel">
        <div className="panel-header">
          <h2>1. 上傳品管回收率紀錄</h2>
          <div className="actions">
            <button type="button" className="btn-primary" onClick={handleLoadSample}>
              載入範例資料
            </button>
            {dataset && (
              <button type="button" onClick={handleClear}>
                清除資料
              </button>
            )}
          </div>
        </div>

        <p className="muted tool-hint">
          支援上傳 <code>.xlsx</code>、<code>.xls</code>、<code>.csv</code>（必填{' '}
          <code>Date</code>、<code>Recovery (%)</code>，選填 <code>QC Sample</code>、
          <code>Element</code>）。系統會自動取<strong>前 20 筆</strong>建立基準線（CL、±2SD、±3SD），並檢核後續數據。
        </p>

        <div className="actions" style={{ marginBottom: '12px' }}>
          <label className="field" style={{ flex: '1 1 280px' }}>
            <span>上傳品管檔案（例如 lcs_pb_recovery.csv）</span>
            <input type="file" accept=".xlsx,.xls,.csv" onChange={handleFileUpload} />
          </label>
        </div>

        <div className="actions">
          {groups.length > 1 && (
            <label className="inline-control">
              <span>切換品管分組：</span>
              <select
                value={activeGroup?.groupKey ?? ''}
                onChange={(e) => {
                  setSelectedGroupKey(e.target.value);
                  setHoveredSeq(null);
                }}
              >
                {groups.map((g) => (
                  <option key={g.groupKey} value={g.groupKey}>
                    {g.label}（{g.validPoints.length} 筆）
                  </option>
                ))}
              </select>
            </label>
          )}

          <label className="inline-control">
            <span>小數位數：</span>
            <select value={decimals} onChange={(e) => setDecimals(Number(e.target.value))}>
              {[1, 2, 3, 4].map((d) => (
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

      {/* 2. 統計摘要與互動式管制圖 */}
      {activeGroup ? (
        <>
          <section className="panel">
            <div className="panel-header">
              <div>
                <h2>
                  2. 管制圖與統計摘要：<span className="mono">{activeGroup.label}</span>
                </h2>
                <div className="summary-pills">
                  <span className="stat-pill">有效筆數：{activeGroup.validPoints.length}</span>
                  <span className="stat-pill">基準期：前 {activeGroup.baselineCount} 筆</span>
                  <span
                    className={`stat-pill ${
                      activeGroup.outOfControlCount > 0 ? 'stat-pill-error' : 'stat-pill-ok'
                    }`}
                  >
                    失控：{activeGroup.outOfControlCount} 筆
                  </span>
                  <span className="stat-pill">警告：{activeGroup.warningCount} 筆</span>
                  {activeGroup.invalidRows.length > 0 && (
                    <span className="stat-pill stat-pill-error">
                      格式異常略過：{activeGroup.invalidRows.length} 筆
                    </span>
                  )}
                </div>
              </div>

              <div className="actions">
                <button
                  type="button"
                  className="btn-primary"
                  onClick={handleExportPng}
                  disabled={!chartData}
                >
                  下載 PNG 圖檔
                </button>
                <button type="button" onClick={handleExportSvg} disabled={!chartData}>
                  下載 SVG 圖檔
                </button>
                <button type="button" onClick={handleExportXlsx}>
                  匯出 Excel (.xlsx)
                </button>
                <button type="button" onClick={handleExportCsv}>
                  匯出 CSV
                </button>
                <button
                  type="button"
                  onClick={handleSaveHistory}
                  disabled={!isConfigured}
                  title={isConfigured ? '儲存統計摘要至雲端紀錄' : '尚未設定 Supabase 連線'}
                >
                  儲存雲端紀錄
                </button>
              </div>
            </div>

            {activeGroup.isBaselineShort && activeGroup.hasEnoughData && (
              <p className="message-info" style={{ marginTop: 0, marginBottom: '12px' }}>
                此分組有效筆數為 {activeGroup.validPoints.length} 筆（不足 20 筆），已自動改用全部現有資料計算基準線。
              </p>
            )}

            {!activeGroup.hasEnoughData ? (
              <p className="message-error">
                有效資料不足 2 筆，無法計算標準差與管制界線，請確認檔案內容。
              </p>
            ) : (
              <>
                {/* 統計數值橫條 */}
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(135px, 1fr))',
                    gap: '10px',
                    marginBottom: '16px',
                  }}
                >
                  {[
                    { label: '中心線 CL (Mean)', val: `${formatQcNum(activeGroup.cl, decimals)}%`, color: '#1d4ed8' },
                    { label: '標準差 SD (n-1)', val: `${formatQcNum(activeGroup.sd, decimals)}%`, color: '#334155' },
                    { label: '上管制線 UCL (+3SD)', val: `${formatQcNum(activeGroup.ucl, decimals)}%`, color: '#dc2626' },
                    { label: '上警告線 UWL (+2SD)', val: `${formatQcNum(activeGroup.uwl, decimals)}%`, color: '#d97706' },
                    { label: '下警告線 LWL (-2SD)', val: `${formatQcNum(activeGroup.lwl, decimals)}%`, color: '#d97706' },
                    { label: '下管制線 LCL (-3SD)', val: `${formatQcNum(activeGroup.lcl, decimals)}%`, color: '#dc2626' },
                  ].map((item) => (
                    <div
                      key={item.label}
                      style={{
                        padding: '10px 12px',
                        borderRadius: '8px',
                        border: '1px solid var(--border)',
                        background: 'var(--bg-page)',
                      }}
                    >
                      <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{item.label}</div>
                      <div
                        className="mono"
                        style={{ fontSize: '16px', fontWeight: 700, color: item.color, marginTop: '2px' }}
                      >
                        {item.val}
                      </div>
                    </div>
                  ))}
                </div>

                {/* 互動式 SVG 管制圖 */}
                {chartData && (
                  <div className="chart-wrap" style={{ position: 'relative' }}>
                    <svg
                      ref={svgRef}
                      viewBox={`0 0 ${chartData.width} ${chartData.height}`}
                      className="calibration-svg"
                      role="img"
                      aria-label={`QC 品管管制圖 ${activeGroup.label}`}
                    >
                      {/* 純白底色（讓匯出的 PNG / SVG 乾淨清晰） */}
                      <rect
                        x={0}
                        y={0}
                        width={chartData.width}
                        height={chartData.height}
                        fill="#ffffff"
                      />

                      {/* 圖表標題 */}
                      <text
                        x={chartData.padLeft}
                        y={24}
                        fontSize="14"
                        fontWeight="700"
                        fill="#0f172a"
                        fontFamily="sans-serif"
                      >
                        QC 品管管制圖 — {activeGroup.label}（前 {activeGroup.baselineCount} 筆基準）
                      </text>

                      {/* 前 20 筆基準區淺藍底色 */}
                      <rect
                        x={chartData.padLeft}
                        y={chartData.padTop}
                        width={Math.max(0, chartData.dividerX - chartData.padLeft)}
                        height={chartData.plotH}
                        fill="#eff6ff"
                      />

                      {/* 基準區 / 監控區標籤 */}
                      <text
                        x={chartData.padLeft + 8}
                        y={chartData.padTop + 16}
                        fontSize="11"
                        fill="#1d4ed8"
                        fontWeight="600"
                        fontFamily="sans-serif"
                      >
                        基準期（前 {activeGroup.baselineCount} 筆）
                      </text>
                      {chartData.hasMonitorPhase && (
                        <>
                          <line
                            x1={chartData.dividerX}
                            y1={chartData.padTop}
                            x2={chartData.dividerX}
                            y2={chartData.padTop + chartData.plotH}
                            stroke="#64748b"
                            strokeWidth="1.2"
                            strokeDasharray="4 4"
                          />
                          <text
                            x={chartData.dividerX + 8}
                            y={chartData.padTop + 16}
                            fontSize="11"
                            fill="#475569"
                            fontWeight="600"
                            fontFamily="sans-serif"
                          >
                            監控期（第 {activeGroup.baselineCount + 1} 筆起）
                          </text>
                        </>
                      )}

                      {/* Y 軸格線與刻度 */}
                      {chartData.yTicks.map((val, idx) => {
                        const y = chartData.yForValue(val);
                        return (
                          <g key={idx}>
                            <line
                              x1={chartData.padLeft}
                              y1={y}
                              x2={chartData.padLeft + chartData.plotW}
                              y2={y}
                              stroke="#e2e8f0"
                              strokeWidth="1"
                            />
                            <text
                              x={chartData.padLeft - 8}
                              y={y + 4}
                              textAnchor="end"
                              fontSize="11"
                              fill="#64748b"
                              fontFamily="monospace"
                            >
                              {val.toFixed(1)}%
                            </text>
                          </g>
                        );
                      })}

                      {/* 畫框軸線 */}
                      <rect
                        x={chartData.padLeft}
                        y={chartData.padTop}
                        width={chartData.plotW}
                        height={chartData.plotH}
                        fill="none"
                        stroke="#cbd5e1"
                        strokeWidth="1"
                      />

                      {/* UCL / UWL / CL / LWL / LCL 參考線與右側標籤 */}
                      {[
                        {
                          name: 'UCL (+3SD)',
                          val: activeGroup.ucl!,
                          color: '#dc2626',
                          dash: '6 4',
                          width: 1.4,
                        },
                        {
                          name: 'UWL (+2SD)',
                          val: activeGroup.uwl!,
                          color: '#d97706',
                          dash: '4 4',
                          width: 1.2,
                        },
                        {
                          name: 'CL (Mean)',
                          val: activeGroup.cl!,
                          color: '#1d4ed8',
                          dash: '',
                          width: 1.6,
                        },
                        {
                          name: 'LWL (-2SD)',
                          val: activeGroup.lwl!,
                          color: '#d97706',
                          dash: '4 4',
                          width: 1.2,
                        },
                        {
                          name: 'LCL (-3SD)',
                          val: activeGroup.lcl!,
                          color: '#dc2626',
                          dash: '6 4',
                          width: 1.4,
                        },
                      ].map((refLine) => {
                        const y = chartData.yForValue(refLine.val);
                        return (
                          <g key={refLine.name}>
                            <line
                              x1={chartData.padLeft}
                              y1={y}
                              x2={chartData.padLeft + chartData.plotW}
                              y2={y}
                              stroke={refLine.color}
                              strokeWidth={refLine.width}
                              strokeDasharray={refLine.dash || undefined}
                            />
                            <text
                              x={chartData.padLeft + chartData.plotW + 6}
                              y={y + 4}
                              fontSize="10.5"
                              fontWeight="600"
                              fill={refLine.color}
                              fontFamily="monospace"
                            >
                              {refLine.name.split(' ')[0]} {refLine.val.toFixed(decimals)}%
                            </text>
                          </g>
                        );
                      })}

                      {/* 折線 */}
                      <polyline
                        fill="none"
                        stroke="#334155"
                        strokeWidth="1.6"
                        points={chartData.polylinePoints}
                      />

                      {/* 數據點 */}
                      {chartData.coords.map(({ point, x, y }) => {
                        const color = getPointColor(point.status);
                        const isHovered = hoveredSeq === point.seq;
                        const radius = isHovered
                          ? 6.5
                          : point.status === 'out_of_control'
                            ? 5
                            : 4;

                        return (
                          <g
                            key={point.seq}
                            style={{ cursor: 'pointer' }}
                            onMouseEnter={() => setHoveredSeq(point.seq)}
                            onMouseLeave={() => setHoveredSeq(null)}
                          >
                            {point.status !== 'normal' && (
                              <circle
                                cx={x}
                                cy={y}
                                r={radius + 3}
                                fill="none"
                                stroke={color}
                                strokeWidth="1.5"
                                opacity="0.45"
                              />
                            )}
                            <circle
                              cx={x}
                              cy={y}
                              r={radius}
                              fill={color}
                              stroke="#ffffff"
                              strokeWidth="1.5"
                            />
                            {/* 加大隱形感應範圍讓滑鼠更好瞄準 */}
                            <circle cx={x} cy={y} r={10} fill="transparent" />
                          </g>
                        );
                      })}

                      {/* X 軸日期標籤 */}
                      {chartData.xTicks.map(({ point, x }) => (
                        <text
                          key={point.seq}
                          x={x}
                          y={chartData.padTop + chartData.plotH + 20}
                          textAnchor="middle"
                          fontSize="10.5"
                          fill="#475569"
                          fontFamily="monospace"
                        >
                          {point.date}
                        </text>
                      ))}

                      {/* 圖例 */}
                      <g transform={`translate(${chartData.padLeft}, ${chartData.height - 18})`}>
                        <circle cx={6} cy={-4} r={4} fill="#1d4ed8" />
                        <text x={15} y={0} fontSize="11" fill="#334155" fontFamily="sans-serif">
                          正常
                        </text>
                        <circle cx={62} cy={-4} r={4} fill="#d97706" />
                        <text x={71} y={0} fontSize="11" fill="#334155" fontFamily="sans-serif">
                          警告／趨勢（超 ±2SD 或連續 7 點同側）
                        </text>
                        <circle cx={292} cy={-4} r={4.5} fill="#dc2626" />
                        <text x={302} y={0} fontSize="11" fill="#334155" fontFamily="sans-serif">
                          失控（超 ±3SD 或連續 2 點超同側 ±2SD）
                        </text>
                      </g>
                    </svg>

                    {/* 互動提示列（固定在圖表下方，避免遮住點位且手機也好讀） */}
                    <div
                      style={{
                        marginTop: '10px',
                        padding: '8px 12px',
                        borderRadius: '6px',
                        background: '#ffffff',
                        border: '1px solid var(--border)',
                        fontSize: '13px',
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: '12px',
                        alignItems: 'center',
                        minHeight: '38px',
                      }}
                    >
                      {hoveredCoord ? (
                        <>
                          <span className="mono" style={{ fontWeight: 700 }}>
                            #{hoveredCoord.point.seq}｜{hoveredCoord.point.date}
                          </span>
                          <span className="mono">
                            回收率：<strong>{hoveredCoord.point.recovery.toFixed(decimals)}%</strong>
                          </span>
                          <span className="mono muted">
                            ({hoveredCoord.point.zScore !== null
                              ? `${hoveredCoord.point.zScore >= 0 ? '+' : ''}${hoveredCoord.point.zScore.toFixed(2)} SD`
                              : '—'})
                          </span>
                          <span>
                            區段：{hoveredCoord.point.phase === 'baseline' ? '基準期' : '監控期'}
                          </span>
                          <span
                            className={
                              hoveredCoord.point.status === 'out_of_control'
                                ? 'status-error'
                                : hoveredCoord.point.status === 'warning'
                                  ? 'status-warning'
                                  : 'status-ok'
                            }
                          >
                            {statusLabel(hoveredCoord.point.status)}
                            {hoveredCoord.point.rules.length > 0
                              ? `（${hoveredCoord.point.rules.join('、')}）`
                              : ''}
                          </span>
                        </>
                      ) : (
                        <span className="muted">
                          將滑鼠移到管制圖上的任一個點，即可檢視該日期的回收率、SD 差距與觸發規則。
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </>
            )}
          </section>

          {/* 3. 品管數據與異常明細表 */}
          <section className="panel">
            <div className="panel-header">
              <h2>3. 品管數據與異常判定明細</h2>
              <div className="actions">
                <button
                  type="button"
                  className={tableFilter === 'all' ? 'btn-primary btn-secondary' : 'btn-secondary'}
                  onClick={() => setTableFilter('all')}
                >
                  全部資料（{activeGroup.validPoints.length}）
                </button>
                <button
                  type="button"
                  className={tableFilter === 'abnormal' ? 'btn-primary btn-secondary' : 'btn-secondary'}
                  onClick={() => setTableFilter('abnormal')}
                >
                  僅看異常／警告（{activeGroup.outOfControlCount + activeGroup.warningCount}）
                </button>
              </div>
            </div>

            {filteredTablePoints.length === 0 ? (
              <p className="muted" style={{ margin: 0 }}>
                太棒了！目前篩選條件下沒有異常或警告點位。
              </p>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th className="num">#</th>
                      <th>日期</th>
                      <th>區段</th>
                      <th className="num">Recovery (%)</th>
                      <th className="num">與 CL 差距 (SD)</th>
                      <th>判定狀態</th>
                      <th>觸發規則</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredTablePoints.map((p) => (
                      <tr
                        key={p.seq}
                        className={
                          p.status === 'out_of_control'
                            ? 'row-error'
                            : p.status === 'warning'
                              ? 'row-warning'
                              : undefined
                        }
                        onMouseEnter={() => setHoveredSeq(p.seq)}
                        onMouseLeave={() => setHoveredSeq(null)}
                      >
                        <td className="mono num muted">{p.seq}</td>
                        <td className="mono">{p.date}</td>
                        <td>{p.phase === 'baseline' ? '基準期' : '監控期'}</td>
                        <td className="mono num" style={{ fontWeight: 600 }}>
                          {p.recovery.toFixed(decimals)}%
                        </td>
                        <td className="mono num">
                          {p.zScore !== null
                            ? `${p.zScore >= 0 ? '+' : ''}${p.zScore.toFixed(2)}`
                            : '—'}
                        </td>
                        <td>
                          <span
                            className={
                              p.status === 'out_of_control'
                                ? 'status-error'
                                : p.status === 'warning'
                                  ? 'status-warning'
                                  : 'status-ok'
                            }
                          >
                            {statusLabel(p.status)}
                          </span>
                        </td>
                        <td>
                          {p.rules.length > 0 ? (
                            <span
                              className={
                                p.status === 'out_of_control' ? 'status-error' : 'status-warning'
                              }
                            >
                              {p.rules.join('；')}
                            </span>
                          ) : (
                            <span className="muted">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {activeGroup.invalidRows.length > 0 && (
              <div style={{ marginTop: '14px' }}>
                <p className="message-error" style={{ marginTop: 0 }}>
                  以下 {activeGroup.invalidRows.length} 筆因格式異常已略過（不計入基準線與圖表）：
                  {activeGroup.invalidRows
                    .map((r) => `第 ${r.rowIndex} 列（${r.date}：${r.errorReason}）`)
                    .join('、')}
                </p>
              </div>
            )}
          </section>
        </>
      ) : (
        <section className="empty-state">
          <p style={{ margin: 0 }}>
            尚未載入品管資料。請於上方選擇 <code>.xlsx</code> / <code>.csv</code> 檔案，或直接點選
            <strong>「載入範例資料」</strong>預覽 40 天鉛（Pb）品管管制圖。
          </p>
        </section>
      )}

      {/* 4. 雲端歷史紀錄（設定 Supabase 後顯示） */}
      {isConfigured && (
        <section className="panel">
          <h2>雲端歷史紀錄</h2>
          {historyLoading ? (
            <p className="muted">正在載入紀錄…</p>
          ) : historyList.length === 0 ? (
            <p className="muted" style={{ margin: 0 }}>
              尚無雲端歷史紀錄。完成分析後可點選「儲存雲端紀錄」保留統計摘要。
            </p>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>時間</th>
                    <th>紀錄標題</th>
                    <th className="num">CL (%)</th>
                    <th className="num">SD (%)</th>
                    <th>操作</th>
                  </tr>
                </thead>
                <tbody>
                  {historyList.map((item) => (
                    <tr key={item.id}>
                      <td className="mono">
                        {new Date(item.created_at).toLocaleString('zh-TW')}
                      </td>
                      <td>{item.title}</td>
                      <td className="mono num">
                        {item.payload?.cl !== null && item.payload?.cl !== undefined
                          ? Number(item.payload.cl).toFixed(2)
                          : '—'}
                      </td>
                      <td className="mono num">
                        {item.payload?.sd !== null && item.payload?.sd !== undefined
                          ? Number(item.payload.sd).toFixed(2)
                          : '—'}
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn-secondary"
                          onClick={() => handleDeleteHistory(item.id)}
                        >
                          刪除
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
