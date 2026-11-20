import { useMemo, useState, type ChangeEvent } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { exportToCsv, exportToXlsx, parseSpreadsheetFile } from '../../lib/fileIO';
import { saveToolHistory } from '../../lib/history';
import {
  buildExceededExportRows,
  buildMergedExportRows,
  DEFAULT_PESTICIDE_LIMITS,
  mergeBatches,
  parseLimitsRows,
  type BatchDataset,
  type PesticideLimit,
} from './logic';
import { loadSampleBatches } from './sampleData';

const TOOL_ID = 'merge';

export function MergeTool() {
  const { isConfigured } = useAuth();
  const [batches, setBatches] = useState<BatchDataset[]>(() => loadSampleBatches());
  const [limits, setLimits] = useState<PesticideLimit[]>(DEFAULT_PESTICIDE_LIMITS);
  const [limitsSourceName, setLimitsSourceName] = useState<string>('系統內建示範容許量');
  const [batchFilter, setBatchFilter] = useState<string>('ALL');
  const [matrixFilter, setMatrixFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  async function handleBatchUpload(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    if (files.length === 0) return;

    setError(null);
    setStatusMessage(null);

    try {
      const loaded: BatchDataset[] = [];
      for (const file of files) {
        const parsed = await parseSpreadsheetFile(file);
        loaded.push({
          fileName: parsed.fileName,
          headers: parsed.headers,
          rows: parsed.rows,
        });
      }

      setBatches((prev) => {
        const map = new Map(prev.map((b) => [b.fileName, b]));
        for (const item of loaded) {
          map.set(item.fileName, item);
        }
        return Array.from(map.values());
      });
      setStatusMessage(`已匯入 ${loaded.length} 份批次檔。`);
    } catch (err) {
      setError(err instanceof Error ? err.message : '批次檔讀取失敗');
    } finally {
      event.target.value = '';
    }
  }

  async function handleLimitsUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    setError(null);
    setStatusMessage(null);

    try {
      const parsed = await parseSpreadsheetFile(file);
      const nextLimits = parseLimitsRows(parsed.headers, parsed.rows);
      setLimits(nextLimits);
      setLimitsSourceName(parsed.fileName);
      setStatusMessage(`已套用自訂容許量對照表：${parsed.fileName}（共 ${nextLimits.length} 項農藥）。`);
    } catch (err) {
      setError(err instanceof Error ? err.message : '容許量對照表讀取失敗');
    } finally {
      event.target.value = '';
    }
  }

  function handleClearBatches() {
    setBatches([]);
    setBatchFilter('ALL');
    setMatrixFilter('ALL');
    setStatusFilter('ALL');
    setStatusMessage(null);
    setError(null);
  }

  const { mergedRows, exceededRows, batchSummaries } = useMemo(
    () => mergeBatches(batches, limits),
    [batches, limits]
  );

  const uniqueBatchNames = useMemo(
    () => Array.from(new Set(mergedRows.map((r) => r.batchFile))),
    [mergedRows]
  );
  const uniqueMatrices = useMemo(
    () => Array.from(new Set(mergedRows.map((r) => r.matrix).filter(Boolean))),
    [mergedRows]
  );

  const filteredMergedRows = useMemo(() => {
    return mergedRows.filter((row) => {
      if (batchFilter !== 'ALL' && row.batchFile !== batchFilter) return false;
      if (matrixFilter !== 'ALL' && row.matrix !== matrixFilter) return false;
      if (statusFilter === 'EXCEEDED' && row.status !== '超標') return false;
      if (statusFilter === 'ERROR' && row.status !== '異常') return false;
      return true;
    });
  }, [mergedRows, batchFilter, matrixFilter, statusFilter]);

  const okCount = mergedRows.filter((r) => r.status === '合格').length;
  const loqCount = mergedRows.filter((r) => r.status === '合格 (<LOQ)').length;
  const exceededCount = exceededRows.length;
  const errorCount = mergedRows.filter((r) => r.status === '異常').length;

  async function handleSaveHistory() {
    if (mergedRows.length === 0) return;
    setError(null);
    try {
      await saveToolHistory(
        TOOL_ID,
        `多批次彙整（${batches.length} 批次、${mergedRows.length} 筆、超標 ${exceededCount} 筆）`,
        {
          limitsSourceName,
          batchFiles: batches.map((b) => b.fileName),
          totalRows: mergedRows.length,
          exceededCount,
          exceededRows: buildExceededExportRows(exceededRows),
        }
      );
      setStatusMessage('已儲存至雲端歷史紀錄。');
    } catch (err) {
      setError(err instanceof Error ? err.message : '儲存雲端紀錄失敗');
    }
  }

  return (
    <div className="tool-container">
      <section className="panel">
        <h2>1. 上傳多批次檢測檔與容許量對照表</h2>
        <p className="muted tool-hint">
          可一次選取多份批次檔（<code>.xlsx</code> / <code>.csv</code>），系統會自動對應不同欄位名稱與農藥大小寫。
          目前容許量標準：<span className="mono">{limitsSourceName}</span>（{limits.length} 項）。
        </p>

        <div className="actions" style={{ marginBottom: '12px' }}>
          <label className="field" style={{ flex: '1 1 260px' }}>
            <span>上傳批次檔（可複選或分批追加）</span>
            <input type="file" multiple accept=".xlsx,.xls,.csv" onChange={handleBatchUpload} />
          </label>

          <label className="field" style={{ flex: '1 1 260px' }}>
            <span>覆蓋容許量對照表（選填，如 pesticide_limits.csv）</span>
            <input type="file" accept=".xlsx,.xls,.csv" onChange={handleLimitsUpload} />
          </label>
        </div>

        <div className="actions" style={{ justifyContent: 'space-between' }}>
          <div className="summary-pills">
            {batchSummaries.map((b) => (
              <span
                key={b.fileName}
                className={`stat-pill mono ${b.errorMessage ? 'stat-pill-error' : ''}`}
                title={b.errorMessage ?? `共 ${b.rowCount} 筆`}
              >
                {b.fileName}：{b.errorMessage ?? `${b.rowCount} 筆`}
              </span>
            ))}
          </div>
          <div className="actions">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                setBatches(loadSampleBatches());
                setBatchFilter('ALL');
                setMatrixFilter('ALL');
                setStatusFilter('ALL');
                setError(null);
                setStatusMessage('已重新載入三週示範資料。');
              }}
            >
              載入示範資料
            </button>
            {batches.length > 0 && (
              <button type="button" className="btn-secondary" onClick={handleClearBatches}>
                清除全部批次
              </button>
            )}
          </div>
        </div>

        {error && <p className="message-error">{error}</p>}
        {statusMessage && <p className="message-info">{statusMessage}</p>}
      </section>

      {mergedRows.length > 0 && (
        <>
          <section className="panel">
            <div className="panel-header">
              <div>
                <h2>2. 超過容許量清單</h2>
                <div className="summary-pills mono">
                  <span className="stat-pill">批次：{uniqueBatchNames.length}</span>
                  <span className="stat-pill">總筆數：{mergedRows.length}</span>
                  <span className="stat-pill stat-pill-ok">合格：{okCount}</span>
                  <span className="stat-pill">合格 (&lt;LOQ)：{loqCount}</span>
                  <span className={`stat-pill ${exceededCount > 0 ? 'stat-pill-error' : ''}`}>
                    超標：{exceededCount}
                  </span>
                  {errorCount > 0 && <span className="stat-pill stat-pill-error">異常：{errorCount}</span>}
                </div>
              </div>

              <div className="actions">
                <button
                  type="button"
                  disabled={exceededRows.length === 0}
                  onClick={() => exportToXlsx(buildExceededExportRows(exceededRows), '超過容許量清單.xlsx')}
                >
                  匯出超標清單 Excel
                </button>
                <button
                  type="button"
                  disabled={exceededRows.length === 0}
                  onClick={() => exportToCsv(buildExceededExportRows(exceededRows), '超過容許量清單.csv')}
                >
                  匯出超標清單 CSV
                </button>
              </div>
            </div>

            {exceededRows.length === 0 ? (
              <p className="status-ok">所有已彙整批次皆未檢出超過容許量之項目。</p>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>來源批次</th>
                      <th>樣品編號</th>
                      <th>基質</th>
                      <th>農藥名稱</th>
                      <th className="num">檢出濃度 (mg/kg)</th>
                      <th className="num">示範容許量 (mg/kg)</th>
                      <th className="num">LOQ (mg/kg)</th>
                      <th className="num">超標倍數</th>
                    </tr>
                  </thead>
                  <tbody>
                    {exceededRows.map((row) => (
                      <tr key={row.id} className="row-error">
                        <td className="mono">{row.batchFile}</td>
                        <td className="mono">{row.sampleId}</td>
                        <td>{row.matrix}</td>
                        <td className="mono">{row.analyte}</td>
                        <td className="mono num status-error">{row.rawConcText}</td>
                        <td className="mono num">{row.limitMgKg}</td>
                        <td className="mono num">{row.loqMgKg}</td>
                        <td className="mono num status-error">
                          {row.exceedRatio !== null ? `${row.exceedRatio.toFixed(2)}×` : ''}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="panel">
            <div className="panel-header">
              <h2>3. 完整彙整總表（共 {filteredMergedRows.length} 筆）</h2>
              <div className="actions">
                <label className="inline-control">
                  <span>批次</span>
                  <select value={batchFilter} onChange={(e) => setBatchFilter(e.target.value)}>
                    <option value="ALL">全部批次</option>
                    {uniqueBatchNames.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="inline-control">
                  <span>基質</span>
                  <select value={matrixFilter} onChange={(e) => setMatrixFilter(e.target.value)}>
                    <option value="ALL">全部基質</option>
                    {uniqueMatrices.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="inline-control">
                  <span>狀態</span>
                  <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                    <option value="ALL">全部狀態</option>
                    <option value="EXCEEDED">僅看超標</option>
                    <option value="ERROR">僅看異常</option>
                  </select>
                </label>

                <button
                  type="button"
                  onClick={() => exportToXlsx(buildMergedExportRows(mergedRows), '多批次彙整總表.xlsx')}
                >
                  匯出總表 Excel
                </button>
                <button
                  type="button"
                  onClick={() => exportToCsv(buildMergedExportRows(mergedRows), '多批次彙整總表.csv')}
                >
                  匯出總表 CSV
                </button>
                <button
                  type="button"
                  disabled={!isConfigured}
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
                    <th>來源批次</th>
                    <th>樣品編號</th>
                    <th>基質</th>
                    <th>農藥名稱</th>
                    <th className="num">檢出濃度 (mg/kg)</th>
                    <th className="num">示範容許量 (mg/kg)</th>
                    <th className="num">LOQ (mg/kg)</th>
                    <th>判定結果</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredMergedRows.map((row) => (
                    <tr
                      key={row.id}
                      className={
                        row.status === '超標' || row.status === '異常' ? 'row-error' : ''
                      }
                    >
                      <td className="mono">{row.batchFile}</td>
                      <td className="mono">{row.sampleId}</td>
                      <td>{row.matrix}</td>
                      <td className="mono">{row.analyte}</td>
                      <td className="mono num">{row.rawConcText}</td>
                      <td className="mono num">{row.limitMgKg ?? '—'}</td>
                      <td className="mono num">{row.loqMgKg ?? '—'}</td>
                      <td
                        className={
                          row.status === '超標' || row.status === '異常'
                            ? 'status-error'
                            : 'status-ok'
                        }
                      >
                        {row.statusDetail}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
