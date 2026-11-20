import { useState, type ChangeEvent } from 'react';
import { exportToCsv, exportToXlsx, parseSpreadsheetFile } from '../../lib/fileIO';
import { saveToolHistory } from '../../lib/history';
import { processTemplateRows, type ProcessedSample } from './logic';

const TOOL_ID = 'template-tool';

/**
 * 新增工具的標準範本元件
 * 複製此資料夾並依需求修改即可符合 SPEC.md 規範
 */
export function TemplateTool() {
  const [results, setResults] = useState<ProcessedSample[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  async function handleFileUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    setError(null);
    setStatusMessage(null);

    try {
      const parsed = await parseSpreadsheetFile(file, ['樣品編號', '數值']);
      const processed = processTemplateRows(parsed.rows);
      setResults(processed);
      setStatusMessage(`已成功讀取 ${parsed.fileName}（共 ${processed.length} 筆資料）`);
    } catch (err) {
      setError(err instanceof Error ? err.message : '檔案處理失敗');
      setResults([]);
    }
  }

  async function handleSaveHistory() {
    if (results.length === 0) return;
    try {
      await saveToolHistory(TOOL_ID, `運算紀錄 (${results.length} 筆)`, { results });
      setStatusMessage('已儲存至雲端歷史紀錄。');
    } catch (err) {
      setError(err instanceof Error ? err.message : '儲存失敗');
    }
  }

  return (
    <div className="tool-container">
      <section className="panel">
        <h2>1. 上傳資料（Excel / CSV）</h2>
        <input type="file" accept=".xlsx,.xls,.csv" onChange={handleFileUpload} />
        {error && <p className="message-error">{error}</p>}
        {statusMessage && <p className="message-info">{statusMessage}</p>}
      </section>

      {results.length > 0 && (
        <section className="panel">
          <div className="panel-header">
            <h2>2. 運算結果</h2>
            <div className="actions">
              <button
                type="button"
                onClick={() =>
                  exportToXlsx(
                    results.map((r) => ({ 樣品編號: r.sampleId, 數值: r.value })),
                    '運算結果.xlsx'
                  )
                }
              >
                匯出 Excel
              </button>
              <button
                type="button"
                onClick={() =>
                  exportToCsv(
                    results.map((r) => ({ 樣品編號: r.sampleId, 數值: r.value })),
                    '運算結果.csv'
                  )
                }
              >
                匯出 CSV
              </button>
              <button type="button" onClick={handleSaveHistory}>
                儲存雲端紀錄
              </button>
            </div>
          </div>

          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>樣品編號</th>
                  <th className="num">數值</th>
                </tr>
              </thead>
              <tbody>
                {results.map((row, idx) => (
                  <tr key={idx}>
                    <td className="mono">{row.sampleId}</td>
                    <td className="mono num">{row.value.toFixed(4)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
