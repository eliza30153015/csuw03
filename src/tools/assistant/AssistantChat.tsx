import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';

export interface AssistantMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
}

interface AssistantChatProps {
  currentToolId: string;
  currentToolName: string;
  quickPrompts: string[];
  compact?: boolean;
}

function createGreeting(toolName: string, compact: boolean): AssistantMessage {
  const scopeText =
    toolName && toolName !== '工具箱首頁' && toolName !== '實驗室小助手'
      ? `你目前正在使用「${toolName}」。`
      : '歡迎來到我的實驗室工具箱！';

  return {
    id: 'greeting',
    role: 'assistant',
    content: compact
      ? `嗨！我是實驗室小助手，${scopeText}有哪裡不清楚，可以直接點下方問題或打字問我喔！`
      : `嗨！我是「實驗室小助手」。${scopeText}我可以幫你解釋每個工具的步驟、Excel / CSV 必要欄位、TEQ／QC 計算公式或品管名詞。想先了解哪一個部分呢？`,
  };
}

export function AssistantChat({
  currentToolId,
  currentToolName,
  quickPrompts,
  compact = false,
}: AssistantChatProps) {
  const [messages, setMessages] = useState<AssistantMessage[]>(() => [
    createGreeting(currentToolName, compact),
  ]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const listEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  function handleResetChat() {
    setMessages([createGreeting(currentToolName, compact)]);
    setError(null);
    setInput('');
  }

  async function sendQuestion(rawText: string) {
    const text = rawText.trim();
    if (!text || sending) return;

    setError(null);
    const userMsg: AssistantMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: text,
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setSending(true);

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 30000);

    try {
      const apiMessages = nextHistory
        .filter((m) => m.id !== 'greeting')
        .map((m) => ({ role: m.role, content: m.content }));

      const res = await fetch('/api/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        signal: controller.signal,
        body: JSON.stringify({
          messages: apiMessages,
          currentToolId,
          currentToolName,
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        reply?: string;
        error?: string;
      };

      if (!res.ok || !data.reply) {
        throw new Error(data.error || '小助手暫時無法回覆，請稍後再試。');
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: data.reply!,
        },
      ]);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setError('小助手思考時間過長（超過 30 秒），請再試一次或簡短提問。');
      } else {
        setError(err instanceof Error ? err.message : '小助手連線失敗');
      }
    } finally {
      window.clearTimeout(timeoutId);
      setSending(false);
    }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    void sendQuestion(input);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void sendQuestion(input);
    }
  }

  return (
    <div className={`assistant-chat-shell ${compact ? 'compact' : ''}`}>
      {/* 對話訊息區 */}
      <div className="assistant-messages">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`assistant-msg-row ${msg.role === 'user' ? 'user' : 'bot'}`}
          >
            <div className={`assistant-bubble ${msg.role === 'user' ? 'user' : 'bot'}`}>
              {msg.content}
            </div>
          </div>
        ))}

        {sending && (
          <div className="assistant-msg-row bot">
            <div className="assistant-bubble bot muted">正在思考並整理說明中...</div>
          </div>
        )}
        <div ref={listEndRef} />
      </div>

      {/* 常見問題一鍵提問 */}
      {quickPrompts.length > 0 && (
        <div className="assistant-prompts">
          {quickPrompts.map((prompt) => (
            <button
              key={prompt}
              type="button"
              className="assistant-prompt-chip"
              disabled={sending}
              onClick={() => void sendQuestion(prompt)}
            >
              {prompt}
            </button>
          ))}
        </div>
      )}

      {error && <p className="message-error" style={{ margin: '0 0 8px' }}>{error}</p>}

      {/* 輸入列 */}
      <form onSubmit={handleSubmit} className="assistant-input-form">
        <textarea
          rows={compact ? 2 : 2}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="輸入想問的問題（Enter 送出，Shift+Enter 換行）..."
          disabled={sending}
        />
        <div className="assistant-input-actions">
          <button
            type="button"
            className="btn-secondary"
            onClick={handleResetChat}
            disabled={sending}
            title="清空目前對話重新開始"
          >
            開新對話
          </button>
          <button
            type="submit"
            className="btn-primary"
            disabled={sending || !input.trim()}
          >
            {sending ? '回覆中...' : '送出'}
          </button>
        </div>
      </form>
    </div>
  );
}
