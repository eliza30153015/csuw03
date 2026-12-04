import { useEffect, useMemo, useState, type ChangeEvent } from 'react';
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
  buildDetailExportRows,
  buildSummaryExportRows,
  calculateTeq,
  formatNum,
  parseDioxinDataset,
  parseTefRows,
  type TefEntry,
  type TeqDataset,
} from './logic';
import { DEFAULT_WHO2005_TEF, loadSampleDioxinDataset } from './sampleData';

const TOOL_ID = 'teq';

interface TeqHistoryPayload extends Record<string, unknown> {
  fileName: string;
  tefSourceName: string;
  recoveryMin: number;
  recoveryMax: number;
  decimals: number;
  sampleCount: number;
  summaryRows: Array<Record<string, string | number | boolean | null>>;
}

export function TeqTool() {
  const { isConfigured } = useAuth();

  const [dataset, setDataset] = useState<TeqDataset | null>(null);
  const [tefTable, setTefTable] = useState<TefEntry[]>(DEFAULT_WHO2005_TEF);
  const [tefSourceName, setTefSourceName] = useState<string>('WHO 2005 TEF（系統預設）');
  const [showTefTable, setShowTefTable] = useState<boolean>(false);

  const [recoveryMin, setRecoveryMin] = useState<number>(40);
  const [recoveryMax, setRecoveryMax] = useState<number>(130);
  const [decimals, setDecimals] = useState<number>(4);

  const [expandedSample, setExpandedSample] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const [historyList, setHistoryList] = useState<ToolHistoryRecord<TeqHistoryPayload>[]>([]);
  const [historyLoading, setHistoryLoading] = useState<boolean>(false);

  useEffect(() => {
    if (!isConfigured) return;
    let cancelled = false;
    setHistoryLoading(true);
    fetchToolHistory<TeqHistoryPayload>(TOOL_ID)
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

  async function handleSampleUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    setError(null);
    setStatusMessage(null);

    try {
      const parsed = await parseSpreadsheetFile(file);
      const nextDataset = parseDioxinDataset(parsed.fileName, parsed.headers, parsed.rows);
      setDataset(nextDataset);
      setExpandedSample(nextDataset.rows[0]?.sample ?? null);
      setStatusMessage(`已匯入樣品檔：${parsed.fileName}（共 ${nextDataset.rows.length} 筆資料）。`);
    } catch (err) {
      setError(err instanceof Error ? err.message : '樣品檔讀取失敗');
    } finally {
      event.target.value = '';
    }
  }

  async function handleTefUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    setError(null);
    setStatusMessage(null);

    try {
      const parsed = await parseSpreadsheetFile(file);
      const nextTef = parseTefRows(parsed.headers, parsed.rows);
      setTefTable(nextTef);
      setTefSourceName(parsed.fileName);
      setStatusMessage(`已套用自訂 TEF 對照表：${parsed.fileName}（共 ${nextTef.length} 種同源物）。`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'TEF 對照表讀取失敗');
    } finally {
      event.target.value = '';
    }
  }

  function handleResetTef() {
    setTefTable(DEFAULT_WHO2005_TEF);
    setTefSourceName('WHO 2005 TEF（系統預設）');
    setError(null);
    setStatusMessage('已恢復使用系統預設 WHO 2005 TEF 對照表。');
  }

  function handleLoadSampleData() {
    setError(null);
    const sample = loadSampleDioxinDataset();
    const parsed = parseDioxinDataset(sample.fileName, sample.headers, sample.rows);
    setDataset(parsed);
    setExpandedSample(parsed.rows[0]?.sample ?? null);
    setStatusMessage('已載入內建範例資料（5 個樣品 S01～S05 × 17 種戴奧辛同源物）。');
  }

  function handleClearData() {
    setDataset(null);
    setExpandedSample(null);
    setError(null);
    setStatusMessage(null);
  }

  const calcResult = useMemo(() => {
    if (!dataset) return null;
    const minVal = Number.isFinite(recoveryMin) ? recoveryMin : 0;
    const maxVal = Number.isFinite(recoveryMax) ? recoveryMax : 200;
    return calculateTeq(dataset, tefTable, {
      recoveryMin: Math.min(minVal, maxVal),
      recoveryMax: Math.max(minVal, maxVal),
    });
  }, [dataset, tefTable, recoveryMin, recoveryMax]);

  const activeSampleSummary = useMemo(() => {
    if (!calcResult || !expandedSample) return null;
    return calcResult.samples.find((s) => s.sample === expandedSample) ?? null;
  }, [calcResult, expandedSample]);

  function handleExportXlsx() {
    if (!calcResult) return;
    exportMultiSheetXlsx(
      [
        { name: '樣品總覽', rows: buildSummaryExportRows(calcResult, decimals) },
        { name: '同源物明細', rows: buildDetailExportRows(calcResult, decimals) },
      ],
      'dioxin_teq_result.xlsx'
    );
  }

  function handleExportSummaryCsv() {
    if (!calcResult) return;
    exportToCsv(buildSummaryExportRows(calcResult, decimals), 'dioxin_teq_summary.csv');
  }

  function handleExportDetailCsv() {
    if (!calcResult) return;
    exportToCsv(buildDetailExportRows(calcResult, decimals), 'dioxin_teq_detail.csv');
  }

  async function handleSaveHistory() {
    if (!calcResult || !dataset) return;
    setError(null);
    try {
      const summaryRows = buildSummaryExportRows(calcResult, decimals);
      const record = await saveToolHistory<TeqHistoryPayload>(
        TOOL_ID,
        `戴奧辛 TEQ（${dataset.fileName}，${calcResult.samples.length} 樣品）`,
        {
          fileName: dataset.fileName,
          tefSourceName,
          recoveryMin,
          recoveryMax,
          decimals,
          sampleCount: calcResult.samples.length,
          summaryRows,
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

  const isCustomTef = tefSourceName !== 'WHO 2005 TEF（系統預設）';

  return (
    <div className="tool-container">
      {/* 1. 上傳與參數設定 */}
      <section className="panel">
        <div className="panel-header">
          <h2>1. 上傳戴奧辛檢測檔與設定</h2>
          <div className="actions">
            <button type="button" className="btn-primary" onClick={handleLoadSampleData}>
              載入範例資料
            </button>
            {dataset && (
              <button type="button" onClick={handleClearData}>
                清除資料
              </button>
            )}
          </div>
        </div>

        <p className="muted tool-hint">
          支援上傳 <code>.xlsx</code>、<code>.xls</code>、<code>.csv</code> 樣品檔（需含{' '}
          <code>Sample</code>、<code>Congener</code>、<code>Conc (pg/g)</code>、<code>DL (pg/g)</code>，選填{' '}
          <code>13C Recovery (%)</code>）。目前套用權重表：<span className="mono">{tefSourceName}</span>（
          {tefTable.length} 種同源物）。
        </p>

        <div className="actions" style={{ marginBottom: '14px' }}>
          <label className="field" style={{ flex: '1 1 260px' }}>
            <span>上傳樣品檢測檔（例如 dioxin_congeners.csv）</span>
            <input type="file" accept=".xlsx,.xls,.csv" onChange={handleSampleUpload} />
          </label>

          <label className="field" style={{ flex: '1 1 260px' }}>
            <span>自訂 TEF 對照表（選填，預設已內建 WHO 2005）</span>
            <input type="file" accept=".xlsx,.xls,.csv" onChange={handleTefUpload} />
          </label>
        </div>

        <div className="actions" style={{ justifyContent: 'space-between', rowGap: '10px' }}>
          <div className="actions">
            <label className="inline-control">
              <span>13C 回收率合格範圍：</span>
              <input
                type="number"
                className="mono"
                style={{ width: '76px' }}
                value={recoveryMin}
                onChange={(e) => setRecoveryMin(Number(e.target.value))}
              />
              <span>% ～</span>
              <input
                type="number"
                className="mono"
                style={{ width: '76px' }}
                value={recoveryMax}
                onChange={(e) => setRecoveryMax(Number(e.target.value))}
              />
              <span>%</span>
            </label>

            <label className="inline-control">
              <span>小數位數：</span>
              <select value={decimals} onChange={(e) => setDecimals(Number(e.target.value))}>
                {[2, 3, 4, 5, 6].map((d) => (
                  <option key={d} value={d}>
                    {d} 位
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="actions">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setShowTefTable((prev) => !prev)}
            >
              {showTefTable ? '收合 TEF 對照表' : '檢視目前 TEF 表'}
            </button>
            {isCustomTef && (
              <button type="button" className="btn-secondary" onClick={handleResetTef}>
                恢復預設 WHO 2005
              </button>
            )}
          </div>
        </div>

        {showTefTable && (
          <div className="table-wrap" style={{ marginTop: '14px' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Congener（同源物）</th>
                  <th className="num">TEF</th>
                </tr>
              </thead>
              <tbody>
                {tefTable.map((entry, idx) => (
                  <tr key={entry.congener}>
                    <td className="mono muted">{idx + 1}</td>
                    <td className="mono">{entry.congener}</td>
                    <td className="mono num">{entry.tef}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {error && <p className="message-error">{error}</p>}
        {statusMessage && <p className="message-info">{statusMessage}</p>}
      </section>

      {/* 2. 樣品總覽表 */}
      {calcResult ? (
        <>
          <section className="panel">
            <div className="panel-header">
              <div>
                <h2>2. 樣品 TEQ 總覽表</h2>
                <div className="summary-pills">
                  <span className="stat-pill">來源：{dataset?.fileName}</span>
                  <span className="stat-pill stat-pill-ok">樣品數：{calcResult.samples.length}</span>
                  <span className="stat-pill">總筆數：{calcResult.totalRows}</span>
                  {calcResult.hasRecoveryColumn && (
                    <span
                      className={`stat-pill ${
                        calcResult.recoveryFailTotal > 0 ? 'stat-pill-error' : 'stat-pill-ok'
                      }`}
                    >
                      回收率異常：{calcResult.recoveryFailTotal} 筆
                    </span>
                  )}
                  {calcResult.errorTotal > 0 && (
                    <span className="stat-pill stat-pill-error">
                      資料異常：{calcResult.errorTotal} 筆
                    </span>
                  )}
                </div>
              </div>

              <div className="actions">
                <button type="button" className="btn-primary" onClick={handleExportXlsx}>
                  匯出 Excel (.xlsx)
                </button>
                <button type="button" onClick={handleExportSummaryCsv}>
                  匯出總覽 CSV
                </button>
                <button type="button" onClick={handleExportDetailCsv}>
                  匯出明細 CSV
                </button>
                <button
                  type="button"
                  onClick={handleSaveHistory}
                  disabled={!isConfigured}
                  title={isConfigured ? '儲存摘要至雲端歷史紀錄' : '尚未設定 Supabase 連線'}
                >
                  儲存雲端紀錄
                </button>
              </div>
            </div>

            <p className="muted tool-hint">
              遇 <code>ND</code>（未檢出）並列顯示：<strong>LB</strong>（ND = 0）、<strong>MB</strong>（ND =
              0.5 × DL）、<strong>UB</strong>（ND = 1 × DL）；回收率超標僅標註提醒，仍納入 TEQ
              計算。點選任一樣品列可查看下方 17 種同源物明細。
            </p>

            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Sample</th>
                    <th className="num">檢出 / ND</th>
                    <th className="num">總實測濃度 (pg/g)</th>
                    <th className="num">LB TEQ (pg TEQ/g)</th>
                    <th className="num">MB TEQ (pg TEQ/g)</th>
                    <th className="num">UB TEQ (pg TEQ/g)</th>
                    {calcResult.hasRecoveryColumn && <th className="num">回收率異常</th>}
                    <th>品管檢核</th>
                    <th>明細</th>
                  </tr>
                </thead>
                <tbody>
                  {calcResult.samples.map((s) => {
                    const isSelected = expandedSample === s.sample;
                    const hasWarn =
                      s.recoveryFailCount > 0 ||
                      s.missingCongeners.length > 0 ||
                      s.duplicateCongeners.length > 0;
                    const hasErr = s.errorCount > 0;

                    const flags: string[] = [];
                    if (s.recoveryFailCount > 0) flags.push(`回收率超標 (${s.recoveryFailCount})`);
                    if (s.missingCongeners.length > 0)
                      flags.push(`缺少 ${s.missingCongeners.length} 項同源物`);
                    if (s.duplicateCongeners.length > 0) flags.push('重複同源物');
                    if (s.errorCount > 0) flags.push(`資料異常 (${s.errorCount})`);

                    return (
                      <tr
                        key={s.sample}
                        className={hasErr ? 'row-error' : hasWarn ? 'row-warning' : undefined}
                        style={{
                          cursor: 'pointer',
                          outline: isSelected ? '2px solid var(--primary)' : undefined,
                          outlineOffset: isSelected ? '-2px' : undefined,
                        }}
                        onClick={() => setExpandedSample(isSelected ? null : s.sample)}
                      >
                        <td className="mono" style={{ fontWeight: 600 }}>
                          {s.sample}
                        </td>
                        <td className="mono num">
                          {s.detectedCount} / {s.ndCount}
                        </td>
                        <td className="mono num">{formatNum(s.totalConc, decimals)}</td>
                        <td className="mono num">{formatNum(s.teqLB, decimals)}</td>
                        <td className="mono num" style={{ fontWeight: 600 }}>
                          {formatNum(s.teqMB, decimals)}
                        </td>
                        <td className="mono num">{formatNum(s.teqUB, decimals)}</td>
                        {calcResult.hasRecoveryColumn && (
                          <td
                            className={`mono num ${
                              s.recoveryFailCount > 0 ? 'status-warning' : 'status-ok'
                            }`}
                          >
                            {s.recoveryFailCount > 0 ? `${s.recoveryFailCount} 筆` : '0'}
                          </td>
                        )}
                        <td>
                          {flags.length === 0 ? (
                            <span className="status-ok">正常</span>
                          ) : (
                            <span className={hasErr ? 'status-error' : 'status-warning'}>
                              {flags.join('；')}
                            </span>
                          )}
                        </td>
                        <td>
                          <button
                            type="button"
                            className="btn-secondary"
                            onClick={(e) => {
                              e.stopPropagation();
                              setExpandedSample(isSelected ? null : s.sample);
                            }}
                          >
                            {isSelected ? '收合' : '檢視明細'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* 3. 單一樣品 17 種同源物明細 */}
          {activeSampleSummary && (
            <section className="panel">
              <div className="panel-header">
                <h2>
                  3. 同源物明細：<span className="mono">{activeSampleSummary.sample}</span>
                </h2>
                <div className="actions">
                  {calcResult.samples.map((s) => (
                    <button
                      key={s.sample}
                      type="button"
                      className={
                        s.sample === activeSampleSummary.sample
                          ? 'btn-primary btn-secondary'
                          : 'btn-secondary'
                      }
                      onClick={() => setExpandedSample(s.sample)}
                    >
                      {s.sample}
                    </button>
                  ))}
                </div>
              </div>

              {activeSampleSummary.missingCongeners.length > 0 && (
                <p className="message-error" style={{ marginTop: 0, marginBottom: '12px' }}>
                  此樣品缺少以下同源物（共 {activeSampleSummary.missingCongeners.length} 項）：
                  <span className="mono">{activeSampleSummary.missingCongeners.join('、')}</span>
                </p>
              )}

              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Congener（同源物）</th>
                      <th className="num">Conc (pg/g)</th>
                      <th className="num">DL (pg/g)</th>
                      {calcResult.hasRecoveryColumn && <th className="num">13C Recovery (%)</th>}
                      <th className="num">TEF</th>
                      <th className="num">LB TEQ</th>
                      <th className="num">MB TEQ</th>
                      <th className="num">UB TEQ</th>
                      <th className="num">MB 佔比 (%)</th>
                      <th>備註</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeSampleSummary.congeners.map((c) => (
                      <tr
                        key={`${c.sample}-${c.rowIndex}`}
                        className={
                          c.hasError
                            ? 'row-error'
                            : c.recoveryOutOfRange
                              ? 'row-warning'
                              : undefined
                        }
                      >
                        <td className="mono">{c.congener}</td>
                        <td className="mono num">
                          {c.isNd ? (
                            <span className="muted">ND</span>
                          ) : c.concValue !== null ? (
                            formatNum(c.concValue, decimals)
                          ) : (
                            c.concRaw || '—'
                          )}
                        </td>
                        <td className="mono num">
                          {c.dl !== null ? formatNum(c.dl, Math.min(decimals, 4)) : '—'}
                        </td>
                        {calcResult.hasRecoveryColumn && (
                          <td
                            className={`mono num ${
                              c.recoveryOutOfRange ? 'status-warning' : ''
                            }`}
                          >
                            {c.recovery !== null ? `${c.recovery.toFixed(1)}%` : '—'}
                          </td>
                        )}
                        <td className="mono num">{c.tef !== null ? c.tef : '—'}</td>
                        <td className="mono num">{formatNum(c.teqLB, decimals)}</td>
                        <td className="mono num">{formatNum(c.teqMB, decimals)}</td>
                        <td className="mono num">{formatNum(c.teqUB, decimals)}</td>
                        <td className="mono num">
                          {c.mbSharePct !== null ? `${c.mbSharePct.toFixed(2)}%` : '—'}
                        </td>
                        <td>
                          {c.issues.length === 0 ? (
                            <span className="muted">—</span>
                          ) : (
                            <span className={c.hasError ? 'status-error' : 'status-warning'}>
                              {c.issues.join('；')}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      ) : (
        <section className="empty-state">
          <p style={{ margin: 0 }}>
            尚未載入樣品資料。請於上方選擇 <code>.xlsx</code> / <code>.csv</code> 檢測檔，或直接點選
            <strong>「載入範例資料」</strong>快速體驗戴奧辛 TEQ 計算。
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
              尚無雲端歷史紀錄。完成計算後可點選「儲存雲端紀錄」保留摘要。
            </p>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>時間</th>
                    <th>紀錄標題</th>
                    <th className="num">樣品數</th>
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
                      <td className="mono num">{item.payload?.sampleCount ?? '—'}</td>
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
