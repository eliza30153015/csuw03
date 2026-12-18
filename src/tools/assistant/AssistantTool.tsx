import { AssistantChat } from './AssistantChat';
import { DEFAULT_QUICK_PROMPTS } from './knowledge';

export function AssistantTool() {
  return (
    <div className="tool-container">
      <section className="panel">
        <div className="panel-header">
          <div>
            <h2>實驗室小助手（AI 導覽）</h2>
            <p className="muted" style={{ margin: '4px 0 0', fontSize: '13.5px' }}>
              不確定檔案欄位怎麼填、公式怎麼算，或是出現異常提示不知道原因？直接問我就對了！
            </p>
          </div>
        </div>

        <AssistantChat
          currentToolId="assistant"
          currentToolName="實驗室小助手"
          quickPrompts={DEFAULT_QUICK_PROMPTS}
        />
      </section>
    </div>
  );
}
