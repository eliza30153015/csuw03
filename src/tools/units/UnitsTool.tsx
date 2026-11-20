import { useState, type ChangeEvent } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { exportToCsv, exportToXlsx, parseSpreadsheetFile } from '../../lib/fileIO';
import { saveToolHistory } from '../../lib/history';
import {
  buildExportRows,
  convertUnitRows,
  formatReportValue,
  REQUIRED_COLUMNS,
  type UnitConversionRow,
} from './logic';

const TOOL_ID = 'units';

export function UnitsTool() {
  const { isConfigured } = useAuth();
  const [rows, setRows] = useState<UnitConversionRow[]>([]);
  const [fileName, setFileName] = useState<string>('');
  const [decimals, setDecimals] = useState<number>(4);
  const [onlyErrors, setOnlyErrors] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  async function handleFileUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    setError(null);
    setStatusMessage(null);

    try {
      const parsed = await parseSpreadsheetFile(file, [...REQUIRED_COLUMNS]);
      const converted = convertUnitRows(parsed.rows);
      setRows(converted);
      setFileName(parsed.fileName);
      setStatusMessage(`已讀取 ${parsed.fileName}。`);
    } catch (err) {
      setError(err instanceof Error ? err.message : '檔案處理失敗');
      setRows([]);
      setFileName('');
    }
  }

  async function handleSaveHistory() {
    if (rows.length === 0) return;
    setError(null);
    try {
      const errorCount = rows.filter((r) => r.isError).length;
      await saveToolHistory(TOOL_ID, `${fileName || '批次換算'}（共 ${rows.length} 筆，異常 ${errorCount} 筆）`, {
        fileName,
        decimals,
        totalCount: rows.length,
        errorCount,
        rows: buildExportRows(rows, decimals),
      });
      setStatusMessage('已儲存至雲端歷史紀錄。');
    } catch (err) {
      setError(err instanceof Error ? err.message : '儲存雲端紀錄失敗');
    }
  }

  const totalCount = rows.length;
  const errorCount = rows.filter((r) => r.isError).length;
  const normalCount = totalCount - errorCount;
  const visibleRows = onlyErrors ? rows.filter((r) => r.isError) : rows;
  const baseExportName = fileName ? fileName.replace(/\.(xlsx|xls|csv)$/i, '') : '稀釋與單位換算結果';

  return (
    <div className="tool-container">
      <section className="panel">
        <h2>1. 上傳檔案（Excel / CSV）</h2>
        <p className="muted tool-hint">
          必要欄位：樣品編號、樣品類型、元素、上機濃度、單位、稀釋倍數、定容體積 (mL)、樣品重 (g)。
          水樣報告單位為 µg/L，土壤與食品為 mg/kg。
        </p>
        <input type="file" accept=".xlsx,.xls,.csv" onChange={handleFileUpload} />
        {error && <p className="message-error">{error}</p>}
        {statusMessage && <p className="message-info">{statusMessage}</p>}
      </section>

      {rows.length > 0 && (
        <section className="panel">
          <div className="panel-header">
            <div>
              <h2>2. 換算結果</h2>
              <div className="summary-pills mono">
                <span className="stat-pill">總筆數：{totalCount}</span>
                <span className="stat-pill stat-pill-ok">正常：{normalCount}</span>
                <span className={`stat-pill ${errorCount > 0 ? 'stat-pill-error' : ''}`}>
                  異常：{errorCount}
                </span>
              </div>
            </div>

            <div className="actions">
              <label className="inline-control">
                <span>小數位數</span>
                <select
                  value={decimals}
                  onChange={(e) => setDecimals(Number(e.target.value))}
                >
                  {[2, 3, 4, 5, 6].map((d) => (
                    <option key={d} value={d}>
                      {d} 位
                    </option>
                  ))}
                </select>
              </label>

              <label className="inline-control checkbox-control">
                <input
                  type="checkbox"
                  checked={onlyErrors}
                  onChange={(e) => setOnlyErrors(e.target.checked)}
                />
                <span>只看異常列</span>
              </label>

              <button
                type="button"
                onClick={() => exportToXlsx(buildExportRows(rows, decimals), `${baseExportName}_換算結果.xlsx`)}
              >
                匯出 Excel
              </button>
              <button
                type="button"
                onClick={() => exportToCsv(buildExportRows(rows, decimals), `${baseExportName}_換算結果.csv`)}
              >
                匯出 CSV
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

          {visibleRows.length === 0 ? (
            <p className="muted">目前沒有異常列。</p>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>列</th>
                    <th>樣品編號</th>
                    <th>樣品類型</th>
                    <th>元素</th>
                    <th className="num">上機濃度</th>
                    <th>單位</th>
                    <th className="num">稀釋倍數</th>
                    <th className="num">定容體積 (mL)</th>
                    <th className="num">樣品重 (g)</th>
                    <th className="num">報告濃度</th>
                    <th>報告單位</th>
                    <th>狀態／異常說明</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleRows.map((row) => (
                    <tr key={row.rowNumber} className={row.isError ? 'row-error' : ''}>
                      <td className="mono num">{row.rowNumber}</td>
                      <td className="mono">{row.sampleId}</td>
                      <td>{row.sampleType}</td>
                      <td className="mono">{row.element}</td>
                      <td className="mono num">{row.rawConcentration}</td>
                      <td className="mono">{row.unit}</td>
                      <td className="mono num">{row.dilutionFactor}</td>
                      <td className="mono num">{row.finalVolumeMl}</td>
                      <td className="mono num">{row.sampleWeightG}</td>
                      <td className="mono num">
                        {formatReportValue(row.reportValue, decimals)}
                      </td>
                      <td className="mono">{row.reportUnit}</td>
                      <td className={row.isError ? 'status-error' : 'status-ok'}>
                        {row.statusMessage}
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
